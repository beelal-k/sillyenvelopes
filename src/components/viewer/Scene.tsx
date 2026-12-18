"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import { CARDS, type CardPages, type EnvelopeSpec, SURFACES, type Surface } from "@/lib/templates";
import { TAP_MAX_MOVE_PX, TAP_MAX_MS } from "@/lib/config";
import type { LoadedAssets } from "./loadAssets";
import type { Active, Anim } from "./anim";
import { Envelope, FLAP_OPEN_ANGLE } from "./Envelope";
import { Card } from "./Card";

export type HitTarget = "stamp" | "card" | "envelope" | "seal" | "flap";

export interface SceneProps {
  spec: EnvelopeSpec;
  assets: LoadedAssets;
  anim: Anim;
  /** which object drag-rotation applies to (null = locked, e.g. mid-transition) */
  activeRef: React.RefObject<Active | null>;
  stateRef: React.RefObject<string>;
  reducedMotion: boolean;
  onTap: (target: HitTarget | null, face?: Surface) => void;
  /** a pinch-out (or trackpad pinch) on the card: open that face in reading mode */
  onPinchRead: (face?: Surface) => void;
  pages?: CardPages;
  onDragStart: () => void;
  onReady: () => void;
  /** pulling the seal / flap upward opens the envelope */
  pull: { begin: () => boolean; move: (p: number) => void; end: () => void };
  seal?: import("@/lib/seal").SealConfig | null;
}

const PITCH_LIMIT = (35 * Math.PI) / 180;
const EDGE_SNAP = (10 * Math.PI) / 180;
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _p0 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _s = new THREE.Vector3();

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Geometry facts the rig needs to place the card in the pocket. */
export function pocketMetrics(spec: EnvelopeSpec) {
  const card = CARDS[spec.card];
  const rotated = card.height > spec.height; // 5×7 lies sideways in the A7
  const hp = rotated ? card.width : card.height;
  const d = spec.flapDepth * spec.height;
  const yBase = -spec.height / 2 + 0.06 + hp / 2;
  // rise until the card's bottom clears the open flap's tip
  const tipH = -d * Math.cos(FLAP_OPEN_ANGLE);
  const travel = spec.height + tipH + 0.12 - 0.06;
  return { card, rotated, hp, d, yBase, travel, tipH };
}

export function Scene(props: SceneProps) {
  const { spec, assets, anim, activeRef, stateRef, reducedMotion, onTap, onDragStart, onReady, pull, seal, pages, onPinchRead } = props;
  // handlers live in refs so re-renders (e.g. a hint disappearing mid-drag) never re-bind the listeners
  const pullRef = useRef(pull);
  const tapRef = useRef(onTap);
  const dragStartRef = useRef(onDragStart);
  const pinchRef = useRef(onPinchRead);
  useEffect(() => {
    pinchRef.current = onPinchRead;
    pullRef.current = pull;
    tapRef.current = onTap;
    dragStartRef.current = onDragStart;
  });
  const { gl, camera, scene, size, raycaster } = useThree();
  const envFrame = useRef<THREE.Group>(null);
  const envScale = useRef<THREE.Group>(null);
  const cardRoot = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Group>(null);
  const pm = useMemo(() => pocketMetrics(spec), [spec]);

  // ---- upload all textures to the GPU before revealing anything ----------
  useEffect(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    for (const s of SURFACES) {
      const t = assets.textures[s];
      if (!t) continue;
      t.anisotropy = maxAniso;
      gl.initTexture(t);
    }
    gl.initTexture(assets.perfMask);
    if (assets.sealNormal) gl.initTexture(assets.sealNormal);
    // compile shaders too, then wait two frames so the first visible frame is complete
    gl.compile(scene, camera);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => onReady());
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets]);

  // ---- drag to rotate / tap detection --------------------------------------
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; t: number; id: number; target: HitTarget | null } | null = null;
    let pulling = false;
    let pickedFace: Surface | undefined;
    // pinch detection (two fingers on the card while it's on stage)
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { d0: number; fired: boolean } | null = null;
    const onStage = () => stateRef.current === "CARD_CLOSED" || stateRef.current === "CARD_OPEN";
    const spread = () => {
      const [a, b] = [...touches.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    let last = { x: 0, y: 0, t: 0 };
    let vel = { yaw: 0, pitch: 0 };
    let dragging = false;

    const radPerPx = () => (Math.PI * 1.6) / Math.max(320, Math.min(size.width, 900));

    const onDown = (e: PointerEvent) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2 && onStage()) {
        // second finger: this is a pinch, not a drag
        if (dragging) release();
        down = null;
        dragging = false;
        pinch = { d0: spread().d, fired: false };
        return;
      }
      if (down) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, target: stateRef.current === "SEALED" ? pick(e) : null };
      pulling = false;
      last = { x: e.clientX, y: e.clientY, t: down.t };
      vel = { yaw: 0, pitch: 0 };
      dragging = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    };
    const onMove = (e: PointerEvent) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch) {
        if (touches.size === 2 && !pinch.fired) {
          const sp = spread();
          if (sp.d / Math.max(1, pinch.d0) > 1.12) {
            pick({ clientX: sp.x, clientY: sp.y } as PointerEvent);
            // the reading view takes over these fingers from here
            touches.clear();
            pinch = null;
            down = null;
            pinchRef.current(pickedFace);
          }
        }
        return;
      }
      if (!down || e.pointerId !== down.id) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (!dragging && moved >= TAP_MAX_MOVE_PX) {
        dragging = true;
        const dyUp = down.y - e.clientY;
        const fromFlap = down.target === "seal" || down.target === "flap";
        // an upward pull that starts on the seal (or flap) opens instead of rotating
        if (fromFlap && dyUp > Math.abs(e.clientX - down.x) * 0.8 && pullRef.current.begin()) pulling = true;
        else dragStartRef.current();
      }
      if (!dragging) return;
      if (pulling) {
        pullRef.current.move(Math.max(0, down.y - e.clientY) / Math.max(1, size.height));
        return;
      }
      const active = activeRef.current;
      const now = performance.now();
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      const dt = Math.max(1, now - last.t);
      last = { x: e.clientX, y: e.clientY, t: now };
      if (!active) return;
      const k = radPerPx();
      const dyaw = dx * k;
      const dpitch = dy * k * 0.8;
      vel = { yaw: 0.8 * vel.yaw + 0.2 * (dyaw / dt), pitch: 0.8 * vel.pitch + 0.2 * (dpitch / dt) };
      if (active === "envelope") {
        anim.envYawT += dyaw;
        anim.envPitchT = THREE.MathUtils.clamp(anim.envPitchT + dpitch, -PITCH_LIMIT, PITCH_LIMIT);
      } else {
        anim.cardYawT += dyaw;
        anim.cardPitchT = THREE.MathUtils.clamp(anim.cardPitchT + dpitch, -PITCH_LIMIT, PITCH_LIMIT);
      }
    };
    const release = () => {
      const active = activeRef.current;
      if (!active) return;
      // fling, then avoid resting edge-on
      const flingMs = 140;
      const key = active === "envelope" ? "env" : "card";
      let yaw = anim[`${key}YawT`] + vel.yaw * flingMs;
      const pitch = THREE.MathUtils.clamp(anim[`${key}PitchT`] + vel.pitch * flingMs * 0.5, -PITCH_LIMIT, PITCH_LIMIT);
      const m = ((yaw % Math.PI) + Math.PI) % Math.PI; // 0..π, π/2 = edge-on
      if (Math.abs(m - Math.PI / 2) < EDGE_SNAP) {
        // spring to whichever face is nearer
        yaw = Math.round(yaw / Math.PI) * Math.PI;
      }
      anim[`${key}YawT`] = yaw;
      anim[`${key}PitchT`] = pitch;
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (pinch) {
        if (touches.size === 0) pinch = null;
        return;
      }
      if (!down || e.pointerId !== down.id) return;
      const dt = performance.now() - down.t;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const wasDrag = dragging;
      const wasPull = pulling;
      down = null;
      dragging = false;
      pulling = false;
      if (wasPull) {
        pullRef.current.end();
        return;
      }
      if (wasDrag) {
        release();
        return;
      }
      if (moved < TAP_MAX_MOVE_PX && dt < TAP_MAX_MS) {
        const target = pick(e);
        if (process.env.NODE_ENV !== "production") console.debug("[tap]", target);
        tapRef.current(target, pickedFace);
      }
    };
    const onCancel = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (pinch && touches.size === 0) pinch = null;
      if (!down || e.pointerId !== down.id) return;
      if (pulling) pullRef.current.end();
      else if (dragging) release();
      down = null;
      dragging = false;
      pulling = false;
    };

    const ndc = new THREE.Vector2();
    const isShown = (o: THREE.Object3D | null) => {
      for (let p = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    };
    const pick = (e: PointerEvent): HitTarget | null => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(scene.children, true).filter((h) => h.object.userData.hit && isShown(h.object));
      pickedFace = hits.find((h) => h.object.userData.face)?.object.userData.face as Surface | undefined;
      if (!hits.length) return null;
      const solid = hits.find((h) => !h.object.userData.area);
      const limit = solid ? solid.distance : Infinity;
      const stamp = hits.find((h) => h.object.userData.hit === "stamp" && h.distance <= limit + 0.05);
      if (stamp) return "stamp";
      if (stateRef.current === "SEALED") {
        const lid = hits.find((h) => (h.object.userData.hit === "seal" || h.object.userData.hit === "flap") && h.distance <= limit + 0.05);
        if (lid) return lid.object.userData.hit as HitTarget;
      }
      const card = hits.find((h) => h.object.userData.hit === "card" && h.distance <= limit + 0.3);
      if (card) return "card";
      return (solid ?? hits[0]).object.userData.hit as HitTarget;
    };

    // trackpad pinch (ctrl+wheel) on desktop
    const onWheel = (e: WheelEvent) => {
      if (!onStage()) return;
      e.preventDefault();
      if (e.ctrlKey && e.deltaY < 0) {
        pick(e as unknown as PointerEvent);
        pinchRef.current(pickedFace);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("lostpointercapture", onCancel);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("lostpointercapture", onCancel);
    };
  }, [gl, camera, scene, raycaster, size.width, size.height, anim, activeRef, stateRef]);

  // ---- per-frame: apply the animated scalars to transforms -----------------
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 10);
    anim.envYaw += (anim.envYawT - anim.envYaw) * k;
    anim.envPitch += (anim.envPitchT - anim.envPitch) * k;
    anim.cardYaw += (anim.cardYawT - anim.cardYaw) * k;
    anim.cardPitch += (anim.cardPitchT - anim.cardPitch) * k;

    const ef = envFrame.current;
    const es = envScale.current;
    const cr = cardRoot.current;
    if (!ef || !es || !cr) return;

    // envelope
    const bob = reducedMotion ? 0 : anim.bob;
    const bobY = Math.sin(t * 1.5) * 0.09 * bob;
    const sway = Math.sin(t * 0.9) * 0.035 * bob;
    const slideDrop = -anim.slide * pm.travel * 0.35;
    const awayE = smooth(0, 1, anim.away);
    ef.position.set(0, THREE.MathUtils.lerp(bobY + slideDrop, -3.3, awayE), THREE.MathUtils.lerp(0, -3.2, awayE));
    _e.set(anim.envPitch, anim.envYaw, sway + awayE * 0.08, "XYZ");
    ef.quaternion.setFromEuler(_e);
    const sq = anim.squish;
    es.scale.set((1 - 0.4 * awayE) * (1 + sq * 0.04), (1 - 0.4 * awayE) * (1 - sq * 0.05), 1 - 0.4 * awayE);
    ef.updateMatrixWorld();

    // card: pocket pose (in envelope frame) → stage pose (world)
    const envS = 1 - 0.4 * awayE;
    const peek =
      stateRef.current === "FLAP_OPEN" && !reducedMotion ? Math.pow(0.5 + 0.5 * Math.sin(t * 2.4), 6) * 0.22 : 0;
    const y = pm.yBase + anim.slide * pm.travel + peek + anim.peek * 0.35;
    _v.set(0, y * envS, 0);
    _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI);
    if (pm.rotated) _q.multiply(_q2.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    _m.compose(_v, _q, _s.set(1, 1, 1));
    // envFrame carries no scale (that lives on envScale), so its world matrix is rigid
    _m.premultiply(ef.matrixWorld);
    _m.decompose(_p0, _q0, _s);

    const l = anim.lift;
    const le = l * l * (3 - 2 * l);
    // stage pose
    _e.set(anim.cardPitch, anim.cardYaw, 0, "XYZ");
    _q2.setFromEuler(_e);
    const stageY = anim.frameY;
    cr.position.set(
      THREE.MathUtils.lerp(_p0.x, 0, le),
      THREE.MathUtils.lerp(_p0.y, stageY, le) + Math.sin(l * Math.PI) * 0.6,
      THREE.MathUtils.lerp(_p0.z, 0.6, le) + Math.sin(l * Math.PI) * 1.2,
    );
    cr.quaternion.copy(_q0).slerp(_q2, le);
    // a little celebratory twirl on the way out
    if (l > 0 && l < 1) cr.rotateZ(Math.sin(l * Math.PI) * 0.18);
    const cardS = THREE.MathUtils.lerp(envS, 1, le);
    cr.scale.setScalar(cardS);

    // shadow follows the framing floor
    if (shadowRef.current) shadowRef.current.position.y = anim.frameY - anim.frameH * 0.47;

    // camera framing
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const dist = Math.max((anim.frameH * 1.07) / 2 / tanH, anim.frameW / 2 / tanH / aspect);
    const kc = 1 - Math.exp(-dt * 5);
    cam.position.x += (0 - cam.position.x) * kc;
    // aim a touch low so content sits above the bottom action bar
    const camY = anim.frameY - anim.frameH * 0.07;
    cam.position.y += (camY - cam.position.y) * kc;
    cam.position.z += (dist + 0.6 - cam.position.z) * kc;
    cam.lookAt(0, cam.position.y, 0);
  });

  return (
    <>
      <hemisphereLight args={["#fffdf8", "#d8cbbb", 1.25]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 6, 8]} intensity={1.45} color="#fffaf2" />
      <directionalLight position={[-3, 2, -8]} intensity={1.1} color="#fff6ee" />
      <group ref={envFrame}>
        <group ref={envScale}>
          <Envelope spec={spec} assets={assets} anim={anim} seal={seal} />
        </group>
      </group>
      <group ref={cardRoot}>
        <Card card={pm.card} assets={assets} anim={anim} pages={pages} />
      </group>
      <group ref={shadowRef}>
        <ContactShadows opacity={0.32} scale={22} blur={2.6} far={9} resolution={256} color="#6b5a48" />
      </group>
    </>
  );
}

export { FLAP_OPEN_ANGLE };

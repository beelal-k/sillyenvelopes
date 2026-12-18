"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { flapPath, flattenPath, type EnvelopeSpec } from "@/lib/templates";
import type { SealConfig } from "@/lib/seal";
import type { Anim } from "./anim";
import { ENV_T } from "./geometry";
import { TEX_R, macroHeight, sealShape, type SealShape } from "./sealArt";

/** Seal radius in inches for an envelope. */
export const sealRadius = (spec: EnvelopeSpec) => Math.min(spec.width, spec.height) * 0.1;

/** Depth (inches) of the closed flap's lowest point at the centre line: where the seal sits. */
export function flapTipDepth(spec: EnvelopeSpec) {
  const Wpx = spec.flapPx.w;
  const fh = spec.flapPx.h;
  const pts = flattenPath(flapPath(spec.flap, Wpx, fh), 24);
  const cx = Wpx / 2;
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if ((a.x - cx) * (b.x - cx) > 0 || a.x === b.x) {
      if (a.x === cx) best = Math.max(best, a.y);
      continue;
    }
    const t = (cx - a.x) / (b.x - a.x);
    best = Math.max(best, a.y + t * (b.y - a.y));
  }
  return (best / fh) * spec.flapDepth * spec.height;
}

// The flap's outer face sits this far behind the back panel's outer face.
const FLAP_OUTER_Z = -ENV_T - 0.006 - 0.0015;
const GAP = -ENV_T - FLAP_OUTER_Z; // 0.0075
const HOVER = 0.0004;

/** Outline polygon ∩ vertical line x → [yBot, yTop] */
function columnSpan(poly: { x: number; y: number }[], x: number): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((a.x - x) * (b.x - x) > 0 || a.x === b.x) continue;
    const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * One half of the seal in seal units (z up), then scaled to inches and turned to face -Z.
 * upper: the part above the crack (rides on the flap). lower: stays on the envelope body and
 * is lifted by `lift` (seal units) so both tops line up even though the flap sits proud of the back.
 */
function buildHalf(shape: SealShape, upper: boolean, lift: number, R: number) {
  const poly = Array.from({ length: 360 }, (_, i) => {
    const t = (i / 360) * Math.PI * 2;
    const r = shape.outline(t);
    return { x: Math.cos(t) * r, y: Math.sin(t) * r };
  });
  const xMax = Math.max(...poly.map((p) => p.x)) - 1e-4;
  const xMin = Math.min(...poly.map((p) => p.x)) + 1e-4;
  const NX = 80;
  const NY = 20;
  const liftAt = (h: number) => (upper ? 0 : lift * Math.min(1, h / 0.02));
  const H = (x: number, y: number) => {
    const h = macroHeight(shape, x, y);
    return h + liftAt(h);
  };

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const wallPos: number[] = [];
  const wallNrm: number[] = [];
  const wallUv: number[] = [];
  const wallIdx: number[] = [];
  let prevWall = -1;

  for (let i = 0; i <= NX; i++) {
    const x = xMin + ((xMax - xMin) * i) / NX;
    const span = columnSpan(poly, x) ?? [0, 0];
    const c = Math.min(span[1], Math.max(span[0], shape.crack(x)));
    const lo = upper ? c : span[0];
    const hi = upper ? span[1] : c;
    for (let j = 0; j <= NY; j++) {
      const y = lo + ((hi - lo) * j) / NY;
      pos.push(x, y, H(x, y));
      uv.push(0.5 + x / (2 * TEX_R), 0.5 + y / (2 * TEX_R));
    }
    if (i > 0) {
      for (let j = 0; j < NY; j++) {
        const a = (i - 1) * (NY + 1) + j;
        const b = i * (NY + 1) + j;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    // broken face along the crack
    const crackY = shape.crack(x);
    if (crackY > span[0] && crackY < span[1]) {
      const top = H(x, crackY);
      const bottom = upper ? 0 : -lift;
      const slope = (shape.crack(x + 0.01) - shape.crack(x - 0.01)) / 0.02;
      const nl = Math.hypot(slope, 1);
      const s = upper ? -1 : 1;
      const base = wallPos.length / 3;
      wallPos.push(x, crackY, top, x, crackY, bottom);
      for (let k = 0; k < 2; k++) wallNrm.push((-slope / nl) * s, (1 / nl) * s, 0);
      wallUv.push(0.5 + x / (2 * TEX_R), 0.5 + crackY / (2 * TEX_R), 0.5 + x / (2 * TEX_R), 0.5 + crackY / (2 * TEX_R));
      if (prevWall >= 0) wallIdx.push(prevWall, base, base + 1, prevWall, base + 1, prevWall + 1);
      prevWall = base;
    } else {
      prevWall = -1;
    }
  }

  const finish = (g: THREE.BufferGeometry) => {
    g.scale(R, R, R);
    g.rotateY(Math.PI); // face -Z; mirrors x so the design reads correctly from behind
    return g;
  };
  const surface = new THREE.BufferGeometry();
  surface.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  surface.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  surface.setIndex(idx);
  surface.computeVertexNormals();
  const wall = new THREE.BufferGeometry();
  wall.setAttribute("position", new THREE.Float32BufferAttribute(wallPos, 3));
  wall.setAttribute("normal", new THREE.Float32BufferAttribute(wallNrm, 3));
  wall.setAttribute("uv", new THREE.Float32BufferAttribute(wallUv, 2));
  wall.setIndex(wallIdx);
  return { surface: finish(surface), wall: finish(wall) };
}

interface Crumb {
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  s: number;
}

export function useWaxSeal(spec: EnvelopeSpec, cfg: SealConfig | null | undefined, normalMap: THREE.Texture | null) {
  return useMemo(() => {
    if (!cfg) return null;
    const R = sealRadius(spec);
    const shape = sealShape(cfg);
    const tip = flapTipDepth(spec);
    const upper = buildHalf(shape, true, 0, R);
    const lower = buildHalf(shape, false, GAP / R, R);
    const color = new THREE.Color(cfg.color);
    const metal = cfg.metallic;
    const wax = new THREE.MeshPhysicalMaterial({
      color,
      roughness: metal ? 0.42 : 0.4,
      metalness: metal ? 0.55 : 0,
      clearcoat: metal ? 0.2 : 0.45,
      clearcoatRoughness: 0.45,
      normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      side: THREE.DoubleSide,
    });
    const broken = new THREE.MeshStandardMaterial({
      color: color.clone().lerp(new THREE.Color("#ffffff"), 0.12),
      roughness: 0.85,
      metalness: metal ? 0.3 : 0,
      side: THREE.DoubleSide,
    });
    const crumbGeo = new THREE.IcosahedronGeometry(1, 0);
    // crumbs start along the crack, in the envelope body's frame (x mirrored like the seal)
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const crumbs: Crumb[] = Array.from({ length: 9 }, () => {
      const sx = (rnd() - 0.5) * 1.5;
      return {
        p: new THREE.Vector3(-sx * R, spec.height / 2 - tip + shape.crack(sx) * R, -ENV_T - 0.05 * R),
        v: new THREE.Vector3((rnd() - 0.5) * 1.6, 0.6 + rnd() * 1.1, -(0.5 + rnd() * 1.2)),
        spin: new THREE.Vector3(rnd() * 14, rnd() * 14, rnd() * 14),
        s: (0.035 + rnd() * 0.045) * R,
      };
    });
    return { R, tip, upper, lower, wax, broken, crumbGeo, crumbs };
  }, [spec, cfg, normalMap]);
}

type SealParts = NonNullable<ReturnType<typeof useWaxSeal>>;

/** The half that rides on the flap. Mount inside the flap group (hinge at y=0). */
export function WaxSealUpper({ parts, anim }: { parts: SealParts; anim: Anim }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((st) => {
    const g = ref.current;
    if (!g) return;
    const c = anim.sealCrack;
    const w = anim.sealStrain * (1 - c);
    const t = st.clock.elapsedTime;
    g.position.set(0, -parts.tip + 0.05 * parts.R * c, FLAP_OUTER_Z - (-ENV_T - 0.006) - HOVER - 0.012 * c);
    g.rotation.set(-0.12 * c, 0, Math.sin(t * 38) * 0.03 * w);
  });
  return (
    <group ref={ref}>
      <mesh geometry={parts.upper.surface} material={parts.wax} userData={{ hit: "seal" }} />
      <mesh geometry={parts.upper.wall} material={parts.broken} />
    </group>
  );
}

/** The half that stays on the envelope back, plus the crumbs. Mount in the envelope body. */
export function WaxSealLower({ spec, parts, anim }: { spec: EnvelopeSpec; parts: SealParts; anim: Anim }) {
  const ref = useRef<THREE.Group>(null);
  const crumbRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((st) => {
    const g = ref.current;
    if (!g) return;
    const c = anim.sealCrack;
    const w = anim.sealStrain * (1 - c);
    const t = st.clock.elapsedTime;
    g.position.set(0, spec.height / 2 - parts.tip - 0.025 * parts.R * c, -ENV_T - HOVER);
    g.rotation.set(0, 0, 0.05 * c + Math.sin(t * 38 + 1) * 0.03 * w);
    const k = anim.sealCrumbs;
    const T = 0.9 * k;
    parts.crumbs.forEach((cr, i) => {
      const m = crumbRefs.current[i];
      if (!m) return;
      m.visible = k > 0 && k < 1;
      if (!m.visible) return;
      m.position.set(cr.p.x + cr.v.x * T, cr.p.y + cr.v.y * T - 0.5 * 5.5 * T * T, cr.p.z + cr.v.z * T);
      m.rotation.set(cr.spin.x * T, cr.spin.y * T, cr.spin.z * T);
      const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      m.scale.set(cr.s * fade, cr.s * fade, cr.s * 0.55 * fade);
    });
  });
  useEffect(() => () => {
    parts.upper.surface.dispose();
    parts.upper.wall.dispose();
    parts.lower.surface.dispose();
    parts.lower.wall.dispose();
    parts.wax.dispose();
    parts.broken.dispose();
    parts.crumbGeo.dispose();
  }, [parts]);
  return (
    <>
      <group ref={ref}>
        <mesh geometry={parts.lower.surface} material={parts.wax} userData={{ hit: "seal" }} />
        <mesh geometry={parts.lower.wall} material={parts.broken} />
      </group>
      {parts.crumbs.map((_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            crumbRefs.current[i] = m;
          }}
          geometry={parts.crumbGeo}
          material={parts.wax}
          visible={false}
        />
      ))}
    </>
  );
}

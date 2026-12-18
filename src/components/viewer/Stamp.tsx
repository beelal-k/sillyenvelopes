"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { STAMP, type EnvelopeSpec } from "@/lib/templates";
import { PEEL_MODE } from "@/lib/config";
import type { LoadedAssets } from "./loadAssets";
import type { Anim } from "./anim";
import { ENV_T } from "./geometry";
import { createStampCurlMaterial } from "./stampCurlMaterial";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function Stamp({ spec, assets, anim }: { spec: EnvelopeSpec; assets: LoadedAssets; anim: Anim }) {
  const w = STAMP.width;
  const h = STAMP.height;
  const inset = STAMP.insetFrac * spec.width;
  const cx = spec.width / 2 - inset - w / 2;
  const cy = spec.height / 2 - inset - h / 2;

  const rootRef = useRef<THREE.Group>(null);
  const pivotRef = useRef<THREE.Group>(null);
  const flyRef = useRef<THREE.Group>(null);

  const { geo, hitGeo, material, uniforms } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(w, h, 36, 44);
    const hitGeo = new THREE.PlaneGeometry(w * 1.15, h * 1.15);
    const { material, uniforms } = createStampCurlMaterial(assets.textures.stamp!, assets.perfMask);
    material.alphaTest = 0.02;
    return { geo, hitGeo, material, uniforms };
  }, [assets, w, h]);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ visible: false }), []);

  useEffect(
    () => () => {
      geo.dispose();
      hitGeo.dispose();
      material.dispose();
      hitMat.dispose();
    },
    [geo, hitGeo, material, hitMat],
  );

  // axis through the top-right corner, perpendicular to the BL→TR diagonal
  const liftAxis = useMemo(() => new THREE.Vector3(-h, w, 0).normalize(), [w, h]);

  useFrame(() => {
    const root = rootRef.current;
    const pivot = pivotRef.current;
    const fly = flyRef.current;
    if (!root || !pivot || !fly) return;
    root.visible = !anim.stampGone;
    if (anim.stampGone) return;

    uniforms.uProgress.value = PEEL_MODE === "curl" ? anim.stampCurl : 0;

    const p = anim.stampLift;
    // 1) corner lifts (rotation about the top-right edge)
    const corner = PEEL_MODE === "lift" ? smooth(0, 0.3, p) * 0.55 : 0;
    pivot.quaternion.setFromAxisAngle(liftAxis, -corner);
    // 2) tilt, rise toward the camera, drift away with a spin, fade
    const f = smooth(0.2, 1, p);
    fly.position.set(f * 2.6, f * 1.8, f * 3.2);
    fly.rotation.set(-f * 0.9, f * 0.6, -f * 2.2);
    fly.scale.setScalar(1 - 0.35 * f);
    material.opacity = 1 - smooth(0.55, 1, p);
  });

  return (
    <group ref={rootRef} position={[cx, cy, ENV_T + 0.004]}>
      <group ref={flyRef}>
        {/* pivot at the top-right corner */}
        <group ref={pivotRef} position={[w / 2, h / 2, 0]}>
          <mesh geometry={geo} material={material} position={[-w / 2, -h / 2, 0]} userData={{ hit: "stamp" }} />
        </group>
      </group>
      <mesh geometry={hitGeo} material={hitMat} position-z={0.01} userData={{ hit: "stamp", area: true }} />
    </group>
  );
}

"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { EnvelopeSpec } from "@/lib/templates";
import type { LoadedAssets } from "./loadAssets";
import type { Anim } from "./anim";
import {
  ENV_T,
  backFacingPlane,
  buildBackInnerGeometry,
  buildBackPanelGeometry,
  buildFlapGeometries,
  buildPocketWallGeometry,
} from "./geometry";
import { Stamp } from "./Stamp";
import type { SealConfig } from "@/lib/seal";
import { WaxSealLower, WaxSealUpper, useWaxSeal } from "./WaxSeal";

/**
 * Open flap angle (radians). Past 180° so the open flap leans back, away from the viewer:
 * the card then slides out in front of it, and the lining still faces the camera.
 */
export const FLAP_OPEN_ANGLE = (200 * Math.PI) / 180;

const PAPER = { roughness: 0.85, metalness: 0 };

export function Envelope({ spec, assets, anim, seal }: { spec: EnvelopeSpec; assets: LoadedAssets; anim: Anim; seal?: SealConfig | null }) {
  const W = spec.width;
  const sealParts = useWaxSeal(spec, seal, assets.sealNormal);
  const H = spec.height;
  const flapRef = useRef<THREE.Group>(null);

  const geos = useMemo(() => {
    const flap = buildFlapGeometries(spec);
    return {
      front: new THREE.PlaneGeometry(W, H),
      frontInner: backFacingPlane(W, H),
      back: buildBackPanelGeometry(spec),
      backInner: buildBackInnerGeometry(spec),
      pocket: buildPocketWallGeometry(spec),
      flapOuter: flap.outer,
      flapInner: flap.inner,
      sideV: new THREE.PlaneGeometry(ENV_T * 2, H),
      sideH: new THREE.PlaneGeometry(W, ENV_T * 2),
    };
  }, [spec, W, H]);

  const mats = useMemo(() => {
    const t = assets.textures;
    const tint = assets.liningTint;
    const shade = tint.clone().multiplyScalar(0.82);
    return {
      front: new THREE.MeshStandardMaterial({ map: t.envelope_front, ...PAPER }),
      back: new THREE.MeshStandardMaterial({ map: t.envelope_back, ...PAPER, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      inner: new THREE.MeshStandardMaterial({ color: shade, ...PAPER }),
      pocket: new THREE.MeshStandardMaterial({ map: t.lining, ...PAPER }),
      flapOuter: new THREE.MeshStandardMaterial({ map: t.flap_outside, ...PAPER, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      flapInner: new THREE.MeshStandardMaterial({ map: t.lining, ...PAPER }),
      edge: new THREE.MeshStandardMaterial({ color: assets.paperTint.clone().multiplyScalar(0.92), ...PAPER, side: THREE.DoubleSide }),
    };
  }, [assets]);

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geos, mats],
  );

  useFrame(() => {
    if (flapRef.current) flapRef.current.rotation.x = anim.flap * FLAP_OPEN_ANGLE;
  });

  const env = { hit: "envelope" };
  const flap = { hit: "flap" };

  return (
    <group>
      <mesh geometry={geos.front} material={mats.front} position-z={ENV_T} userData={env} />
      <mesh geometry={geos.frontInner} material={mats.inner} position-z={ENV_T - 0.004} userData={env} />
      <mesh geometry={geos.pocket} material={mats.pocket} position-z={ENV_T - 0.01} userData={env} />
      <mesh geometry={geos.back} material={mats.back} position-z={-ENV_T} userData={env} />
      <mesh geometry={geos.backInner} material={mats.inner} position-z={-ENV_T + 0.004} userData={env} />
      {/* paper edges */}
      <mesh geometry={geos.sideV} material={mats.edge} position-x={-W / 2} rotation-y={Math.PI / 2} userData={env} />
      <mesh geometry={geos.sideV} material={mats.edge} position-x={W / 2} rotation-y={Math.PI / 2} userData={env} />
      <mesh geometry={geos.sideH} material={mats.edge} position-y={-H / 2} rotation-x={Math.PI / 2} userData={env} />
      {/* flap, pivoting on the hinge at the top of the back panel */}
      <group ref={flapRef} position={[0, H / 2, -ENV_T - 0.006]}>
        <mesh geometry={geos.flapOuter} material={mats.flapOuter} position-z={-0.0015} userData={flap} />
        <mesh geometry={geos.flapInner} material={mats.flapInner} position-z={0.0015} userData={flap} />
        {sealParts && <WaxSealUpper parts={sealParts} anim={anim} />}
      </group>
      {sealParts && <WaxSealLower spec={spec} parts={sealParts} anim={anim} />}
      <Stamp spec={spec} assets={assets} anim={anim} />
    </group>
  );
}

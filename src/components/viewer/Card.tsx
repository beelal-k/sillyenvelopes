"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { CardPages, CardSpec, Surface } from "@/lib/templates";
import type { LoadedAssets } from "./loadAssets";
import type { Anim } from "./anim";
import { backFacingPlane } from "./geometry";

export const CARD_OPEN_ANGLE = (170 * Math.PI) / 180;
const PAPER = { roughness: 0.85, metalness: 0 };
const GAP = 0.01;

/**
 * Folded card (4 faces), centred at the origin. Base panel is static; the cover is hinged
 * on the spine (left edge) and swings toward the viewer to open.
 * A 2-face card is a single flat sheet: front and back.
 * Every face mesh carries userData.face so taps know which page to show in reading mode.
 */
export function Card({ card, assets, anim, pages = 4 }: { card: CardSpec; assets: LoadedAssets; anim: Anim; pages?: CardPages }) {
  const cw = card.width;
  const ch = card.height;
  const coverRef = useRef<THREE.Group>(null);
  const shiftRef = useRef<THREE.Group>(null);

  const geos = useMemo(
    () => ({
      front: new THREE.PlaneGeometry(cw, ch),
      back: backFacingPlane(cw, ch),
      edgeV: new THREE.PlaneGeometry(GAP, ch),
      hit: new THREE.BoxGeometry(cw * 1.15, ch * 1.15, 0.2),
    }),
    [cw, ch],
  );
  const mats = useMemo(() => {
    const t = assets.textures;
    return {
      front: new THREE.MeshStandardMaterial({ map: t.card_front, ...PAPER }),
      insideLeft: new THREE.MeshStandardMaterial({ map: t.card_inside_left, ...PAPER }),
      insideRight: new THREE.MeshStandardMaterial({ map: t.card_inside_right, ...PAPER }),
      back: new THREE.MeshStandardMaterial({ map: t.card_back, ...PAPER }),
      edge: new THREE.MeshStandardMaterial({ color: assets.cardTint.clone().multiplyScalar(0.9), ...PAPER, side: THREE.DoubleSide }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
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
    const e = anim.cardOpen;
    if (coverRef.current) {
      coverRef.current.rotation.y = -e * CARD_OPEN_ANGLE;
      // a tiny lift while swinging so the cover never grazes the base
      coverRef.current.position.z = GAP / 2 + Math.sin(e * Math.PI) * 0.04;
    }
    // centre the open spread
    if (shiftRef.current) shiftRef.current.position.x = (e * cw) / 2;
  });

  const tag = (face: Surface) => ({ hit: "card", face });
  if (pages === 2) {
    return (
      <group>
        <mesh geometry={geos.front} material={mats.front} position-z={0.002} userData={tag("card_front")} />
        <mesh geometry={geos.back} material={mats.back} position-z={-0.002} userData={tag("card_back")} />
        <mesh geometry={geos.edgeV} material={mats.edge} position={[-cw / 2, 0, 0]} rotation-y={Math.PI / 2} scale-x={0.4} userData={tag("card_front")} />
        <mesh geometry={geos.edgeV} material={mats.edge} position={[cw / 2, 0, 0]} rotation-y={Math.PI / 2} scale-x={0.4} userData={tag("card_front")} />
        <mesh geometry={geos.hit} material={mats.hit} userData={{ hit: "card", area: true }} />
      </group>
    );
  }
  return (
    <group ref={shiftRef}>
      {/* base panel */}
      <mesh geometry={geos.front} material={mats.insideRight} position-z={-GAP / 2 + 0.001} userData={tag("card_inside_right")} />
      <mesh geometry={geos.back} material={mats.back} position-z={-GAP / 2 - 0.001} userData={tag("card_back")} />
      <mesh geometry={geos.edgeV} material={mats.edge} position={[-cw / 2, 0, 0]} rotation-y={Math.PI / 2} userData={tag("card_front")} />
      {/* cover, hinged on the spine */}
      <group ref={coverRef} position={[-cw / 2, 0, GAP / 2]}>
        <mesh geometry={geos.front} material={mats.front} position={[cw / 2, 0, 0.001]} userData={tag("card_front")} />
        <mesh geometry={geos.back} material={mats.insideLeft} position={[cw / 2, 0, -0.001]} userData={tag("card_inside_left")} />
      </group>
      <mesh geometry={geos.hit} material={mats.hit} userData={{ hit: "card", area: true }} />
    </group>
  );
}

import * as THREE from "three";
import { flapPath, pocketCutout, type EnvelopeSpec } from "@/lib/templates";

/** Envelope half-thickness (inches). */
export const ENV_T = 0.03;

/** Remap a geometry's UVs to its XY bounding box (optionally mirrored in U). */
function bboxUV(geo: THREE.BufferGeometry, minX: number, maxX: number, minY: number, maxY: number, mirrorU = false, vMap?: (v: number) => number) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    let u = (pos.getX(i) - minX) / (maxX - minX);
    let v = (pos.getY(i) - minY) / (maxY - minY);
    if (mirrorU) u = 1 - u;
    if (vMap) v = vMap(v);
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** Flap outline as a THREE.Shape in physical units: hinge at y=0, hanging down to y=-depth. */
export function flapShape(spec: EnvelopeSpec): THREE.Shape {
  const Wpx = spec.flapPx.w;
  const fh = spec.flapPx.h;
  const W = spec.width;
  const d = spec.flapDepth * spec.height;
  const X = (x: number) => (x / Wpx - 0.5) * W;
  const Y = (y: number) => -(y / fh) * d;
  const shape = new THREE.Shape();
  for (const p of flapPath(spec.flap, Wpx, fh)) {
    if (p.c === "M") shape.moveTo(X(p.x), Y(p.y));
    else if (p.c === "L") shape.lineTo(X(p.x), Y(p.y));
    else if (p.c === "Q") shape.quadraticCurveTo(X(p.cx), Y(p.cy), X(p.x), Y(p.y));
    else shape.closePath();
  }
  return shape;
}

/**
 * Flap geometries in the flap's local frame (hinge along X at y=0).
 * outer: faces -Z (outside of the envelope back when closed) → flap_outside
 * inner: faces +Z → upper part of lining (flap inside), mirrored so it reads correctly when open.
 */
export function buildFlapGeometries(spec: EnvelopeSpec) {
  const shape = flapShape(spec);
  const W = spec.width;
  const d = spec.flapDepth * spec.height;
  const liningHingeV = 1 - spec.flapPx.h / spec.liningPx.h; // v of hinge line in lining texture

  const outer = new THREE.ShapeGeometry(shape, 24);
  // u = x across width, v: hinge (y=0) → 1, tip (y=-d) → 0
  bboxUV(outer, -W / 2, W / 2, -d, 0);
  outer.rotateY(Math.PI); // face -Z; UVs travel with vertices so artwork is unmirrored from behind

  const inner = new THREE.ShapeGeometry(shape, 24);
  // v_raw: tip 0 → hinge 1. In the lining texture tip is at v=1, hinge at liningHingeV.
  bboxUV(inner, -W / 2, W / 2, -d, 0, true, (v) => 1 - v * (1 - liningHingeV));
  return { outer, inner };
}

/**
 * Back panel: full rectangle with the pocket opening notched out of the top
 * (the region that is always hidden by the closed flap). Faces -Z.
 */
export function buildBackPanelGeometry(spec: EnvelopeSpec) {
  const W = spec.width;
  const H = spec.height;
  const Wpx = spec.flapPx.w;
  const Hpx = spec.panelPx.h;
  const X = (x: number) => (x / Wpx - 0.5) * W;
  const Y = (y: number) => (0.5 - y / Hpx) * H;
  const cut = pocketCutout(spec);
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, H / 2);
  shape.lineTo(X(cut[0].x), Y(cut[0].y));
  for (let i = cut.length - 1; i >= 1; i--) shape.lineTo(X(cut[i].x), Y(cut[i].y));
  shape.lineTo(W / 2, H / 2);
  shape.lineTo(W / 2, -H / 2);
  shape.lineTo(-W / 2, -H / 2);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 12);
  bboxUV(geo, -W / 2, W / 2, -H / 2, H / 2);
  geo.rotateY(Math.PI);
  return geo;
}

/** The inside face of the back panel (faces +Z, plain colour), same outline. */
export function buildBackInnerGeometry(spec: EnvelopeSpec) {
  const g = buildBackPanelGeometry(spec);
  g.rotateY(Math.PI);
  return g;
}

/** Pocket wall: lower part of the lining texture, facing -Z, top edge at the hinge. */
export function buildPocketWallGeometry(spec: EnvelopeSpec) {
  const W = spec.width;
  const H = spec.height;
  const pocketH = (spec.liningPx.h - spec.flapPx.h) / spec.panelPx.h * H;
  const g = new THREE.PlaneGeometry(W, pocketH, 1, 1);
  const hingeV = 1 - spec.flapPx.h / spec.liningPx.h;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * hingeV);
  g.translate(0, H / 2 - pocketH / 2, 0);
  g.rotateY(Math.PI);
  return g;
}

/** Plane facing -Z with correct (unmirrored-from-behind) UVs. */
export function backFacingPlane(w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateY(Math.PI);
  return g;
}

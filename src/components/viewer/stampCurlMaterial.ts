import * as THREE from "three";
import { STAMP } from "@/lib/templates";

export interface CurlUniforms {
  uProgress: { value: number };
  uRadius: { value: number };
  uDir: { value: THREE.Vector2 };
  uOrigin: { value: THREE.Vector2 };
  uLength: { value: number };
  uBackColor: { value: THREE.Color };
}

/**
 * MeshStandardMaterial with a page-curl vertex deformation (§7.3 curl mode).
 * Keeps standard lighting; normals are recomputed analytically on the cylinder.
 * The stamp plane lives in XY (normal +Z), centred at the origin.
 */
export function createStampCurlMaterial(map: THREE.Texture, alphaMap: THREE.Texture) {
  const w = STAMP.width;
  const h = STAMP.height;
  const dir = new THREE.Vector2(w, h).normalize(); // bottom-left → top-right
  const uniforms: CurlUniforms = {
    uProgress: { value: 0 },
    uRadius: { value: 0.12 },
    uDir: { value: dir },
    uOrigin: { value: new THREE.Vector2(-w / 2, -h / 2) },
    uLength: { value: Math.hypot(w, h) },
    uBackColor: { value: new THREE.Color("#f7f3ec") },
  };

  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaMap,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.8,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uProgress;
        uniform float uRadius;
        uniform vec2 uDir;
        uniform vec2 uOrigin;
        uniform float uLength;
        vec3 curlPos;
        vec3 curlNormal;
        void computeCurl(vec3 p) {
          vec2 perp = vec2(-uDir.y, uDir.x);
          vec2 rel = p.xy - uOrigin;
          float d = dot(rel, uDir);
          float e = dot(rel, perp);
          float PI_R = 3.14159265 * uRadius;
          float c = uProgress * (uLength + PI_R);
          float nd = d;
          float z = 0.0;
          // normal in (along-dir, z) space
          vec2 n2 = vec2(0.0, 1.0);
          if (d < c) {
            float s = c - d;
            if (s < PI_R) {
              float th = s / uRadius;
              nd = c - uRadius * sin(th);
              z = uRadius * (1.0 - cos(th));
              n2 = vec2(sin(th), cos(th));
            } else {
              nd = c + (s - PI_R);
              z = 2.0 * uRadius;
              n2 = vec2(0.0, -1.0);
            }
          }
          vec2 xy = uOrigin + uDir * nd + perp * e;
          curlPos = vec3(xy, p.z + z);
          curlNormal = normalize(vec3(uDir * n2.x, n2.y));
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `computeCurl(position);
        vec3 objectNormal = curlNormal;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`,
      )
      .replace("#include <begin_vertex>", /* glsl */ `vec3 transformed = curlPos;`);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform vec3 uBackColor;`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        if (!gl_FrontFacing) diffuseColor.rgb = uBackColor;`,
      );
  };
  // make sure this program isn't shared with a plain standard material
  mat.customProgramCacheKey = () => "stamp-curl-v1";

  return { material: mat, uniforms };
}

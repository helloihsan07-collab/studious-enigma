import * as THREE from "three";
import type { TerrainMaps } from "./textures";
import { TERRAIN_SIZE } from "./world";

/**
 * A dense plane displaced on the GPU by the baked height map (displacement
 * mapping). The shadow pass inherits the displacement automatically.
 */
export function createTerrain(maps: TerrainMaps, detail: THREE.Texture, segments: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    roughnessMap: maps.roughness,
    displacementMap: maps.height,
    displacementScale: maps.heightMax - maps.heightMin,
    displacementBias: maps.heightMin,
    metalness: 0,
    roughness: 1,
  });
  // Layer a tiled detail normal over the macro normal for close-up texture.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.detailNormal = { value: detail };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D detailNormal;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          vec3 dn = texture2D( detailNormal, vNormalMapUv * 46.0 ).xyz * 2.0 - 1.0;
          vec3 dn2 = texture2D( detailNormal, vNormalMapUv * 173.0 ).xyz * 2.0 - 1.0;
          mat3 tbnD = getTangentFrame( - vViewPosition, normal, vNormalMapUv );
          normal = normalize( normal + tbnD * vec3( ( dn.xy + dn2.xy * 0.6 ) * 0.55, 0.0 ) );
        }`,
      );
  };
  // PlaneGeometry normals point +Y after rotation; displacement uses them.
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = "terrain";
  return mesh;
}

import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { LAKE_RADIUS, TERRAIN_SIZE, WATER_LEVEL } from "./world";
import type { TerrainMaps } from "./textures";

/**
 * Planar reflection: the lake re-renders the scene from a camera mirrored in
 * the water plane, then distorts that image with procedural ripples, adds a
 * Fresnel blend, a sun glint and shoreline foam.
 */
export function createWater(maps: TerrainMaps, sunDir: THREE.Vector3, textureSize: [number, number]): Reflector {
  const shader = {
    name: "LakeShader",
    uniforms: {
      color: { value: new THREE.Color(0xffffff) },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      time: { value: 0 },
      sunDir: { value: sunDir },
      heightMap: { value: maps.height },
      heightMin: { value: maps.heightMin },
      heightRange: { value: maps.heightMax - maps.heightMin },
      terrainSize: { value: TERRAIN_SIZE },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = textureMatrix * vec4( position, 1.0 );
        vec4 w = modelMatrix * vec4( position, 1.0 );
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D heightMap;
      uniform float heightMin, heightRange, terrainSize, time;
      uniform vec3 sunDir;
      varying vec4 vUv;
      varying vec3 vWorld;

      vec2 wave( vec2 p, vec2 dir, float freq, float speed, float amp ) {
        float ph = dot( p, dir ) * freq + time * speed;
        return dir * cos( ph ) * amp * freq;
      }

      void main() {
        vec2 p = vWorld.xz;
        vec2 g = vec2( 0.0 );
        g += wave( p, normalize( vec2( 1.0, 0.3 ) ), 0.55, 1.1, 0.06 );
        g += wave( p, normalize( vec2( -0.4, 1.0 ) ), 0.9, 1.6, 0.035 );
        g += wave( p, normalize( vec2( 0.7, -0.8 ) ), 1.9, 2.3, 0.014 );
        g += wave( p, normalize( vec2( -0.9, -0.2 ) ), 3.7, 3.1, 0.006 );
        vec3 n = normalize( vec3( -g.x, 1.0, -g.y ) );

        vec3 V = normalize( cameraPosition - vWorld );
        float fresnel = 0.03 + 0.97 * pow( 1.0 - clamp( dot( n, V ), 0.0, 1.0 ), 5.0 );
        vec4 uv = vUv;
        uv.xy += n.xz * 0.9;
        vec3 refl = min( texture2DProj( tDiffuse, uv ).rgb, vec3( 4.0 ) );
        vec3 deep = vec3( 0.012, 0.035, 0.05 );
        vec3 col = mix( deep, refl, clamp( fresnel * 1.0 + 0.32, 0.0, 1.0 ) );

        vec3 H = normalize( sunDir + V );
        float spec = pow( max( dot( n, H ), 0.0 ), 600.0 ) * 5.0;
        col += vec3( 1.0, 0.72, 0.45 ) * spec;

        vec2 tuv = vec2( p.x / terrainSize + 0.5, 0.5 - p.y / terrainSize );
        float ground = texture2D( heightMap, tuv ).r * heightRange + heightMin;
        float foam = smoothstep( -0.55, -0.05, ground ) * ( 0.55 + 0.45 * sin( p.x * 3.1 + p.y * 2.3 + time * 1.5 ) );
        col = mix( col, vec3( 0.75, 0.72, 0.66 ), foam * 0.55 );
        gl_FragColor = vec4( col, 1.0 );
      }
    `,
  };
  const geo = new THREE.CircleGeometry(LAKE_RADIUS + 17, 128);
  const water = new Reflector(geo, {
    shader,
    textureWidth: textureSize[0],
    textureHeight: textureSize[1],
    clipBias: 0.003,
    multisample: 0,
  });
  water.rotateX(-Math.PI / 2);
  water.position.y = WATER_LEVEL;
  water.name = "water";
  return water;
}

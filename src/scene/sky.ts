import * as THREE from "three";

/** Procedural golden-hour sky dome with a sun disk and fbm clouds. */
export function createSky(sunDir: THREE.Vector3): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      sunDir: { value: sunDir },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize( position );
        vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir;
      uniform float time;
      varying vec3 vDir;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) {
        vec2 i = floor( p ), f = fract( p );
        vec2 u = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), u.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), u.x ), u.y );
      }
      float fbm( vec2 p ) {
        float s = 0.0, a = 0.5;
        for ( int i = 0; i < 5; i ++ ) { s += a * n( p ); p = p * 2.03 + 17.1; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize( vDir );
        float y = d.y;
        float sd = max( dot( d, sunDir ), 0.0 );
        vec3 zenith = vec3( 0.09, 0.16, 0.36 );
        vec3 horizon = vec3( 1.05, 0.55, 0.32 );
        vec3 low = vec3( 0.35, 0.22, 0.24 );
        vec3 col = mix( horizon, zenith, pow( clamp( y, 0.0, 1.0 ), 0.45 ) );
        col = mix( low, col, smoothstep( -0.25, 0.02, y ) );
        col += vec3( 1.4, 0.7, 0.35 ) * pow( sd, 8.0 ) * 0.9;
        col += vec3( 1.0, 0.6, 0.3 ) * pow( sd, 64.0 ) * 1.5;
        // Clouds projected onto a high plane.
        if ( y > 0.0 ) {
          vec2 uv = d.xz / ( y + 0.08 ) * 1.4 + vec2( time * 0.012, time * 0.004 );
          float c = smoothstep( 0.48, 0.78, fbm( uv ) );
          vec3 cloudCol = mix( vec3( 0.55, 0.38, 0.42 ), vec3( 1.6, 0.9, 0.55 ), pow( sd, 3.0 ) );
          col = mix( col, cloudCol, c * smoothstep( 0.0, 0.12, y ) * 0.85 );
        }
        // Sun disk: strongly emissive so it blooms and seeds the light shafts.
        col += vec3( 14.0, 9.0, 5.5 ) * smoothstep( 0.9993, 0.9997, sd );
        gl_FragColor = vec4( col, 1.0 );
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  mesh.renderOrder = -1000;
  mesh.frustumCulled = false;
  mesh.name = "sky";
  return mesh;
}

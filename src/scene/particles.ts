import * as THREE from "three";
import { mulberry32 } from "./noise";

/**
 * GPU particle field advected through a baked flow map. Each particle's
 * position is integrated in the vertex shader from its spawn point using only
 * the current time (fixed-step midpoint integration), so the system has no
 * per-frame state and seeks deterministically.
 */
export class FlowParticles {
  readonly points: THREE.Points;
  private uniforms: Record<string, THREE.IUniform>;

  constructor(flowMap: THREE.Texture, extent: number, count: number, heightAt: (x: number, z: number) => number) {
    const rnd = mulberry32(2024);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seed[i * 4] = rnd();
      seed[i * 4 + 1] = rnd();
      seed[i * 4 + 2] = rnd();
      seed[i * 4 + 3] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), extent * 2);
    void heightAt;

    this.uniforms = {
      uTime: { value: 0 },
      uFlow: { value: flowMap },
      uExtent: { value: extent },
      uLife: { value: 9 },
      uSpeed: { value: 2.4 },
      uIntensity: { value: 0 },
      uPixelRatio: { value: 1 },
      uViewportHeight: { value: 1080 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime, uExtent, uLife, uSpeed, uViewportHeight;
        uniform sampler2D uFlow;
        varying float vFade;
        varying float vSpeed;
        varying float vHue;

        vec2 flowAt( vec2 p ) {
          vec2 uv = p / uExtent * 0.5 + 0.5;
          return ( texture2D( uFlow, uv ).rg * 2.0 - 1.0 ) * uSpeed;
        }

        void main() {
          float cyc = uTime / uLife + seed.z;
          float age = fract( cyc );
          float gen = floor( cyc );
          vec2 rs = fract( seed.xy + gen * vec2( 0.6180339, 0.4142135 ) );
          float ang = rs.x * 6.2831853;
          float rad = sqrt( rs.y ) * uExtent * 0.62;
          vec2 p = vec2( cos( ang ), sin( ang ) ) * rad;

          const int STEPS = 20;
          float h = age * uLife / float( STEPS );
          vec2 v = vec2( 0.0 );
          for ( int i = 0; i < STEPS; i ++ ) {
            vec2 k1 = flowAt( p );
            v = flowAt( p + k1 * h * 0.5 );
            p += v * h;
          }

          float y = 0.35 + seed.w * seed.w * 5.5 + sin( uTime * ( 0.7 + seed.w ) + seed.x * 40.0 ) * 0.35;
          vec4 mv = modelViewMatrix * vec4( p.x, y, p.y, 1.0 );
          gl_Position = projectionMatrix * mv;
          float size = ( 0.07 + 0.11 * fract( seed.x * 13.7 ) ) * uViewportHeight * projectionMatrix[ 1 ][ 1 ] * 0.5;
          gl_PointSize = clamp( size / -mv.z, 1.0, 18.0 );
          vFade = smoothstep( 0.0, 0.12, age ) * ( 1.0 - smoothstep( 0.78, 1.0, age ) );
          vSpeed = clamp( length( v ) / uSpeed, 0.0, 1.0 );
          vHue = fract( seed.y * 7.31 );
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        varying float vFade;
        varying float vSpeed;
        varying float vHue;
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float d = dot( c, c );
          if ( d > 1.0 ) discard;
          float core = exp( -d * 5.0 );
          vec3 slow = mix( vec3( 1.0, 0.62, 0.22 ), vec3( 1.0, 0.85, 0.4 ), vHue );
          vec3 fast = vec3( 0.25, 0.95, 1.0 );
          vec3 col = mix( slow, fast, smoothstep( 0.25, 0.8, vSpeed ) );
          gl_FragColor = vec4( col * core * vFade * uIntensity * 1.6, 1.0 );
        }
      `,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = "flowParticles";
  }

  update(time: number, intensity: number, viewportHeight: number): void {
    this.uniforms.uTime.value = time;
    this.uniforms.uIntensity.value = intensity;
    this.uniforms.uViewportHeight.value = viewportHeight;
    this.points.visible = intensity > 0.001;
  }
}

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }
`;

export const COMMON = /* glsl */ `
  #define PI 3.141592653589793
  #define HALF_PI 1.5707963267948966
  uniform sampler2D tDepth;
  uniform mat4 projInv;
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  vec3 viewPos( vec2 uv ) {
    float d = texture2D( tDepth, uv ).r;
    vec4 v = projInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 );
    return v.xyz / v.w;
  }
`;

/**
 * Ground-truth ambient occlusion (Jimenez et al. 2016) from the depth buffer:
 * for several screen-space slices per pixel it finds the two horizon angles,
 * then integrates cosine-weighted visibility against the projected normal.
 */
export const GTAO_FRAG = /* glsl */ `
  #define SLICES 4
  #define STEPS 7
  ${COMMON}
  uniform mat4 proj;
  uniform vec2 depthTexel;
  uniform float radius;
  varying vec2 vUv;

  void main() {
    float d0 = texture2D( tDepth, vUv ).r;
    if ( d0 >= 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; }
    vec3 P = viewPos( vUv );
    vec3 l = viewPos( vUv - vec2( depthTexel.x, 0.0 ) );
    vec3 r = viewPos( vUv + vec2( depthTexel.x, 0.0 ) );
    vec3 b = viewPos( vUv - vec2( 0.0, depthTexel.y ) );
    vec3 t = viewPos( vUv + vec2( 0.0, depthTexel.y ) );
    vec3 dx = abs( r.z - P.z ) < abs( P.z - l.z ) ? r - P : P - l;
    vec3 dy = abs( t.z - P.z ) < abs( P.z - b.z ) ? t - P : P - b;
    vec3 N = normalize( cross( dx, dy ) );
    vec3 V = normalize( -P );
    vec2 radiusUV = vec2( proj[ 0 ][ 0 ], proj[ 1 ][ 1 ] ) * 0.5 * radius / -P.z;
    float maxR = 0.1;
    radiusUV *= min( 1.0, maxR / max( radiusUV.y, 1e-5 ) );
    float jitterA = ign( gl_FragCoord.xy );
    float jitterB = ign( gl_FragCoord.yx * 1.37 + 11.0 );
    float vis = 0.0;
    for ( int s = 0; s < SLICES; s ++ ) {
      float phi = ( float( s ) + jitterA ) / float( SLICES ) * PI;
      vec2 dir = vec2( cos( phi ), sin( phi ) );
      vec3 dirV = vec3( dir, 0.0 );
      vec3 orthoDir = dirV - dot( dirV, V ) * V;
      vec3 axis = normalize( cross( dirV, V ) );
      vec3 projN = N - axis * dot( N, axis );
      float projLen = length( projN ) + 1e-5;
      float cosN = clamp( dot( projN, V ) / projLen, -1.0, 1.0 );
      float n = sign( dot( projN, orthoDir ) ) * acos( cosN );
      float hc0 = -1.0;
      float hc1 = -1.0;
      for ( int j = 0; j < STEPS; j ++ ) {
        float st = ( float( j ) + jitterB ) / float( STEPS );
        st = st * st + 0.02;
        vec2 off = dir * radiusUV * st;
        vec3 s1 = viewPos( vUv + off ) - P;
        vec3 s0 = viewPos( vUv - off ) - P;
        float l1 = length( s1 ) + 1e-5;
        float l0 = length( s0 ) + 1e-5;
        float w1 = clamp( 1.0 - l1 * l1 / ( radius * radius ), 0.0, 1.0 );
        float w0 = clamp( 1.0 - l0 * l0 / ( radius * radius ), 0.0, 1.0 );
        hc1 = max( hc1, mix( -1.0, dot( s1, V ) / l1, w1 ) );
        hc0 = max( hc0, mix( -1.0, dot( s0, V ) / l0, w0 ) );
      }
      float h0 = n + max( -acos( clamp( hc0, -1.0, 1.0 ) ) - n, -HALF_PI );
      float h1 = n + min( acos( clamp( hc1, -1.0, 1.0 ) ) - n, HALF_PI );
      float sn = sin( n );
      vis += projLen * 0.25 * ( ( -cos( 2.0 * h0 - n ) + cosN + 2.0 * h0 * sn ) + ( -cos( 2.0 * h1 - n ) + cosN + 2.0 * h1 * sn ) );
    }
    float ao = clamp( vis / float( SLICES ), 0.0, 1.0 );
    gl_FragColor = vec4( ao, ao, ao, 1.0 );
  }
`;

/**
 * Raymarched volumetric lighting: marches from the camera to the visible
 * surface through height fog, sampling the sun's shadow map so tree trunks
 * and canopies carve light shafts. Henyey-Greenstein phase for forward scatter.
 */
const VOLUME_FRAG = /* glsl */ `
  #define STEPS 30
  ${COMMON}
  uniform mat4 camWorld;
  uniform vec3 camPos;
  uniform sampler2D shadowDepth;
  uniform mat4 shadowMatrix;
  uniform float hasShadow;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform vec3 ambientColor;
  uniform float density;
  uniform float maxDist;
  uniform float time;
  varying vec2 vUv;

  float h3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  float vnoise( vec3 p ) {
    vec3 i = floor( p ), f = fract( p );
    vec3 u = f * f * ( 3.0 - 2.0 * f );
    return mix(
      mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), u.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), u.x ), u.y ),
      mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), u.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), u.x ), u.y ),
      u.z );
  }

  void main() {
    float d = texture2D( tDepth, vUv ).r;
    vec3 world = ( camWorld * vec4( viewPos( vUv ), 1.0 ) ).xyz;
    vec3 ray = world - camPos;
    float dist = length( ray );
    vec3 rd = ray / max( dist, 1e-4 );
    dist = d >= 0.99999 ? maxDist : min( dist, maxDist );
    float stepLen = dist / float( STEPS );
    float jitter = ign( gl_FragCoord.xy );
    float g = 0.62;
    float c = dot( rd, sunDir );
    float hg = ( 1.0 - g * g ) / ( 12.566 * pow( 1.0 + g * g - 2.0 * g * c, 1.5 ) );
    float iso = 0.0796;
    vec3 inscatter = vec3( 0.0 );
    float T = 1.0;
    for ( int i = 0; i < STEPS; i ++ ) {
      vec3 p = camPos + rd * ( float( i ) + jitter ) * stepLen;
      float lit = 1.0;
      if ( hasShadow > 0.5 ) {
        vec4 sc = shadowMatrix * vec4( p, 1.0 );
        sc.xyz /= sc.w;
        if ( sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0 ) {
          lit = step( sc.z - 0.0015, texture2D( shadowDepth, sc.xy ).r );
        }
      }
      float fog = exp( -max( p.y + 1.0, 0.0 ) * 0.085 );
      float wisps = 0.45 + 1.1 * vnoise( p * 0.11 + vec3( time * 0.22, -time * 0.03, time * 0.08 ) );
      float sigma = density * fog * wisps;
      float ext = sigma * stepLen;
      vec3 L = sunColor * lit * hg + ambientColor * iso;
      inscatter += T * ( 1.0 - exp( -ext ) ) * L;
      T *= exp( -ext );
    }
    gl_FragColor = vec4( inscatter, T );
  }
`;

/** Depth-aware blur used to denoise the half-resolution AO and volume buffers. */
export const BILATERAL_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform sampler2D tDepth;
  uniform vec2 texel;
  uniform float cameraNear, cameraFar;
  varying vec2 vUv;
  float lin( float d ) {
    float z = d * 2.0 - 1.0;
    return 2.0 * cameraNear * cameraFar / ( cameraFar + cameraNear - z * ( cameraFar - cameraNear ) );
  }
  void main() {
    float zc = lin( texture2D( tDepth, vUv ).r );
    vec4 sum = vec4( 0.0 );
    float wsum = 0.0;
    for ( int y = -2; y <= 2; y ++ ) {
      for ( int x = -2; x <= 2; x ++ ) {
        vec2 o = vec2( float( x ), float( y ) ) * texel;
        float z = lin( texture2D( tDepth, vUv + o ).r );
        float w = exp( -abs( z - zc ) / ( 0.04 * zc + 0.05 ) ) * exp( -float( x * x + y * y ) * 0.18 );
        sum += texture2D( tInput, vUv + o ) * w;
        wsum += w;
      }
    }
    gl_FragColor = sum / max( wsum, 1e-4 );
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tAO;
  uniform sampler2D tVolume;
  uniform float aoStrength;
  uniform float debugView;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D( tScene, vUv ).rgb;
    float ao = texture2D( tAO, vUv ).r;
    vec4 vol = texture2D( tVolume, vUv );
    c *= mix( 1.0, ao * ao, aoStrength );
    c = c * vol.a + vol.rgb;
    if ( debugView > 0.5 && debugView < 1.5 ) c = vec3( ao );
    if ( debugView > 1.5 ) c = vol.rgb * 4.0;
    c = min( c, vec3( 6.0e3 ) );
    gl_FragColor = vec4( c, 1.0 );
  }
`;

/** Final grade: warm split tone, vignette, faint chromatic fringe and grain. */
const GradeShader = {
  name: "GradeShader",
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    time: { value: 0 },
    fade: { value: 1 },
  },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float fade;
    varying vec2 vUv;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
    void main() {
      vec2 dc = vUv - 0.5;
      float r2 = dot( dc, dc );
      vec2 ca = dc * r2 * 0.004;
      vec3 c;
      c.r = texture2D( tDiffuse, vUv - ca ).r;
      c.g = texture2D( tDiffuse, vUv ).g;
      c.b = texture2D( tDiffuse, vUv + ca ).b;
      float lum = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      c = mix( c * vec3( 0.92, 0.98, 1.08 ), c * vec3( 1.06, 1.0, 0.9 ), smoothstep( 0.0, 1.2, lum ) );
      c *= mix( 1.0, 0.55, smoothstep( 0.12, 0.62, r2 * 1.6 ) );
      float grain = hash( vUv * 1024.0 + fract( time * 7.13 ) * 91.0 ) - 0.5;
      c += grain * 0.018 * ( 0.4 + lum );
      gl_FragColor = vec4( max( c, 0.0 ) * fade, 1.0 );
    }
  `,
};

export interface PipelineOptions {
  width: number;
  height: number;
  msaa: number;
  effectScale: number;
}

export interface FrameLighting {
  sun: THREE.DirectionalLight;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  ambientColor: THREE.Color;
  time: number;
  fade: number;
  bloomStrength: number;
  fogDensity: number;
}

function shaderMat(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
}

class GroveScenePass extends Pass {
  sceneRT: THREE.WebGLRenderTarget;
  depthRT: THREE.WebGLRenderTarget | null = null;
  aoRT: THREE.WebGLRenderTarget;
  aoBlurRT: THREE.WebGLRenderTarget;
  volRT: THREE.WebGLRenderTarget;
  volBlurRT: THREE.WebGLRenderTarget;
  gtao: THREE.ShaderMaterial;
  volume: THREE.ShaderMaterial;
  blur: THREE.ShaderMaterial;
  composite: THREE.ShaderMaterial;
  quad = new FullScreenQuad();
  lighting!: FrameLighting;
  debugView = 0;

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, opts: PipelineOptions) {
    super();
    const { width, height } = opts;
    const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    this.sceneRT = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: opts.msaa,
      depthTexture,
    });
    const hw = Math.max(1, Math.round(width * opts.effectScale));
    const hh = Math.max(1, Math.round(height * opts.effectScale));
    const half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.aoRT = new THREE.WebGLRenderTarget(hw, hh, half);
    this.aoBlurRT = new THREE.WebGLRenderTarget(hw, hh, half);
    this.volRT = new THREE.WebGLRenderTarget(hw, hh, half);
    this.volBlurRT = new THREE.WebGLRenderTarget(hw, hh, half);

    const depth = { value: depthTexture };
    const projInv = { value: new THREE.Matrix4() };
    this.gtao = shaderMat(GTAO_FRAG, {
      tDepth: depth,
      projInv,
      proj: { value: new THREE.Matrix4() },
      depthTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
      radius: { value: 2.2 },
    });
    this.volume = shaderMat(VOLUME_FRAG, {
      tDepth: depth,
      projInv,
      camWorld: { value: new THREE.Matrix4() },
      camPos: { value: new THREE.Vector3() },
      shadowDepth: { value: null },
      shadowMatrix: { value: new THREE.Matrix4() },
      hasShadow: { value: 0 },
      sunDir: { value: new THREE.Vector3() },
      sunColor: { value: new THREE.Color() },
      ambientColor: { value: new THREE.Color() },
      density: { value: 0.02 },
      maxDist: { value: 110 },
      time: { value: 0 },
    });
    this.blur = shaderMat(BILATERAL_FRAG, {
      tInput: { value: null },
      tDepth: depth,
      texel: { value: new THREE.Vector2(1 / hw, 1 / hh) },
      cameraNear: { value: camera.near },
      cameraFar: { value: camera.far },
    });
    this.composite = shaderMat(COMPOSITE_FRAG, {
      tScene: { value: this.sceneRT.texture },
      tAO: { value: this.aoBlurRT.texture },
      tVolume: { value: this.volBlurRT.texture },
      aoStrength: { value: 0.9 },
      debugView: { value: 0 },
    });
  }

  private draw(renderer: THREE.WebGLRenderer, mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    this.quad.material = mat;
    this.quad.render(renderer);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget): void {
    const cam = this.camera;
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(this.scene, cam);

    cam.updateMatrixWorld();
    this.gtao.uniforms.proj.value.copy(cam.projectionMatrix);
    this.gtao.uniforms.projInv.value.copy(cam.projectionMatrixInverse);
    this.draw(renderer, this.gtao, this.aoRT);
    this.blur.uniforms.tInput.value = this.aoRT.texture;
    this.draw(renderer, this.blur, this.aoBlurRT);

    const L = this.lighting;
    const vu = this.volume.uniforms;
    vu.camWorld.value.copy(cam.matrixWorld);
    vu.camPos.value.setFromMatrixPosition(cam.matrixWorld);
    const shadowTex = L.sun.shadow.map?.depthTexture ?? null;
    vu.shadowDepth.value = shadowTex;
    vu.hasShadow.value = shadowTex ? 1 : 0;
    vu.shadowMatrix.value.copy(L.sun.shadow.matrix);
    vu.sunDir.value.copy(L.sunDir);
    vu.sunColor.value.copy(L.sunColor);
    vu.ambientColor.value.copy(L.ambientColor);
    vu.density.value = L.fogDensity;
    vu.time.value = L.time;
    this.draw(renderer, this.volume, this.volRT);
    this.blur.uniforms.tInput.value = this.volRT.texture;
    this.draw(renderer, this.blur, this.volBlurRT);

    this.composite.uniforms.debugView.value = this.debugView;
    this.draw(renderer, this.composite, writeBuffer);
  }

  dispose(): void {
    [this.sceneRT, this.aoRT, this.aoBlurRT, this.volRT, this.volBlurRT].forEach((rt) => rt.dispose());
    [this.gtao, this.volume, this.blur, this.composite].forEach((m) => m.dispose());
    this.quad.dispose();
  }
}

export class GrovePipeline {
  readonly composer: EffectComposer;
  private scenePass: GroveScenePass;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, opts: PipelineOptions) {
    const target = new THREE.WebGLRenderTarget(opts.width, opts.height, { type: THREE.HalfFloatType, depthBuffer: false });
    this.composer = new EffectComposer(renderer, target);
    this.composer.setPixelRatio(1);
    this.composer.setSize(opts.width, opts.height);
    this.scenePass = new GroveScenePass(scene, camera, opts);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(opts.width, opts.height), 0.8, 0.55, 1.15);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.scenePass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  set debugView(v: number) {
    this.scenePass.debugView = v;
  }

  render(lighting: FrameLighting): void {
    this.scenePass.lighting = lighting;
    this.bloom.strength = lighting.bloomStrength;
    this.grade.uniforms.time.value = lighting.time;
    this.grade.uniforms.fade.value = lighting.fade;
    this.composer.render();
  }

  dispose(): void {
    this.scenePass.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}

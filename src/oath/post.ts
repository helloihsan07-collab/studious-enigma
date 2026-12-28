import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { BILATERAL_FRAG, FULLSCREEN_VERT, GTAO_FRAG } from "../scene/pipeline";

const COMPOSITE = /* glsl */ `
  uniform sampler2D tScene, tAO;
  uniform vec3 aoTint;
  uniform float vignette, saturation;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D( tScene, vUv ).rgb;
    float ao = texture2D( tAO, vUv ).r;
    c *= mix( aoTint, vec3( 1.0 ), ao );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = max( mix( vec3( l ), c, saturation ), 0.0 );
    vec2 d = vUv - 0.5;
    c *= 1.0 - vignette * smoothstep( 0.12, 0.55, dot( d, d ) );
    gl_FragColor = vec4( min( c, vec3( 50.0 ) ), 1.0 );
  }
`;

const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

class ToyPass extends Pass {
  readonly rt: THREE.WebGLRenderTarget;
  readonly ao: THREE.WebGLRenderTarget;
  readonly aoBlur: THREE.WebGLRenderTarget;
  readonly gtao: THREE.ShaderMaterial;
  readonly blur: THREE.ShaderMaterial;
  readonly mix: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  constructor(private scene: THREE.Scene, private cam: THREE.PerspectiveCamera, w: number, h: number) {
    super();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture });
    const o = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const hw = Math.round(w / 2);
    const hh = Math.round(h / 2);
    this.ao = new THREE.WebGLRenderTarget(hw, hh, o);
    this.aoBlur = new THREE.WebGLRenderTarget(hw, hh, o);
    const tDepth = { value: depthTexture };
    const projInv = { value: new THREE.Matrix4() };
    this.gtao = shader(GTAO_FRAG, { tDepth, projInv, proj: { value: new THREE.Matrix4() }, depthTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, radius: { value: 0.55 } });
    this.blur = shader(BILATERAL_FRAG, { tInput: { value: this.ao.texture }, tDepth, texel: { value: new THREE.Vector2(1 / hw, 1 / hh) }, cameraNear: { value: cam.near }, cameraFar: { value: cam.far } });
    this.mix = shader(COMPOSITE, { tScene: { value: this.rt.texture }, tAO: { value: this.aoBlur.texture }, aoTint: { value: new THREE.Color(0.3, 0.2, 0.17) }, vignette: { value: 0.25 }, saturation: { value: 1.08 } });
  }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget): void {
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, this.cam);
    this.gtao.uniforms.proj.value.copy(this.cam.projectionMatrix);
    this.gtao.uniforms.projInv.value.copy(this.cam.projectionMatrixInverse);
    for (const [m, t] of [[this.gtao, this.ao], [this.blur, this.aoBlur], [this.mix, write]] as const) {
      r.setRenderTarget(t);
      this.quad.material = m;
      this.quad.render(r);
    }
  }
  dispose(): void {
    [this.rt, this.ao, this.aoBlur].forEach((t) => t.dispose());
    [this.gtao, this.blur, this.mix].forEach((m) => m.dispose());
    this.quad.dispose();
  }
}

/** Soft toy-like finish: contact shading, light bloom and a gentle vignette. */
export class ToyPost {
  private composer: EffectComposer;
  private pass: ToyPass;
  private bloom: UnrealBloomPass;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number) {
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);
    this.pass = new ToyPass(scene, cam, w, h);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.25, 0.5, 1.05);
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }
  render(o: { bloom: number; vignette: number; saturation: number }): void {
    this.bloom.strength = o.bloom;
    this.pass.mix.uniforms.vignette.value = o.vignette;
    this.pass.mix.uniforms.saturation.value = o.saturation;
    this.composer.render();
  }
  dispose(): void {
    this.pass.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}

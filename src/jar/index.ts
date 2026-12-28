import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CAST, Figure, type Arm, type Pose } from "./figure";
import { GoldJar, hoe } from "./props";
import { buildBazaar, buildCourtyard, buildGrove, buildLane, buildMajlis, type StageSet } from "./sets";
import { CAPTIONS, DURATION, END_CARD, FPS, SHOTS, TITLE, cutFade, type SetName } from "./story";
import { cameraFromKeys, clamp01, lerp, pulse, smooth, type CamKey } from "./util";

export { CAPTIONS, DURATION, END_CARD, FPS, SHOTS, TITLE };
export type { Caption } from "./story";

export interface JarFilm {
  ready: Promise<void>;
  renderAt(time: number): void;
  dispose(): void;
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, fade: { value: 1 }, time: { value: 0 }, warmth: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float fade, time, warmth;
    varying vec2 vUv;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
    void main() {
      vec3 c = texture2D( tDiffuse, vUv ).rgb;
      vec2 d = vUv - 0.5;
      c *= mix( 1.0, 0.62, smoothstep( 0.08, 0.5, dot( d, d ) * 1.8 ) );
      c *= mix( vec3( 1.0 ), vec3( 1.06, 1.0, 0.9 ), warmth );
      c += ( hash( vUv * 900.0 + fract( time * 3.7 ) * 50.0 ) - 0.5 ) * 0.02;
      gl_FragColor = vec4( max( c, 0.0 ) * fade, 1.0 );
    }
  `,
};

/** Walk from a to b over [t0, t1]; returns position, facing and gait. */
function walkPath(t: number, t0: number, t1: number, a: [number, number], b: [number, number], stride = 1.35) {
  const u = clamp01((t - t0) / (t1 - t0));
  const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const x = lerp(a[0], b[0], e);
  const z = lerp(a[1], b[1], e);
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const moving = t > t0 && t < t1 ? 1 : 0;
  const amt = moving * Math.min(1, Math.min(u, 1 - u) * 6);
  return { x, z, face: Math.atan2(b[0] - a[0], b[1] - a[1]), walk: ((e * dist) / stride) * Math.PI * 2, walkAmt: amt };
}

const mixArm = (a: Arm, b: Arm, k: number): Arm => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const REST: Arm = [0.05, 0.02, 0.15];

export function createJarFilm(canvas: HTMLCanvasElement, opts: { width: number; height: number }): JarFilm {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(opts.width, opts.height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(40, opts.width / opts.height, 0.1, 900);
  const sets = {
    bazaar: buildBazaar(),
    grove: buildGrove(),
    lane: buildLane(),
    majlis: buildMajlis(),
    courtyard: buildCourtyard(),
  };

  const buyer = CAST.buyer();
  const seller = CAST.seller();
  const elder = CAST.elder();
  const son = CAST.son();
  const daughter = CAST.daughter();
  const groom = CAST.groom();
  const bride = CAST.bride();
  const extras = Array.from({ length: 12 }, (_, i) => CAST.extra(i));
  const jar = new GoldJar();
  const tool = hoe();
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 14), new THREE.MeshStandardMaterial({ color: 0xffc24a, metalness: 1, roughness: 0.25, emissive: 0xff9a1a, emissiveIntensity: 2.5 }));
  const coins = [coin, coin.clone(), coin.clone()];

  const target = new THREE.WebGLRenderTarget(opts.width, opts.height, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(1);
  composer.setSize(opts.width, opts.height);
  const renderPass = new RenderPass(sets.bazaar.scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(opts.width, opts.height), 0.45, 0.6, 0.9);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const actors = [buyer, seller, elder, son, daughter, groom, bride, ...extras];
  const allProps: THREE.Object3D[] = [jar.group, tool, ...coins];

  function cast(set: StageSet, figures: Figure[], props: THREE.Object3D[]) {
    for (const f of actors) f.root.visible = figures.includes(f);
    for (const p of allProps) p.visible = props.includes(p);
    for (const f of figures) set.scene.add(f.root);
    for (const p of props) set.scene.add(p);
  }

  /** Points the hoe from the buyer's hands toward a target point. */
  function holdHoe(toward: THREE.Vector3) {
    const hand = buyer.handWorld("R").add(buyer.handWorld("L")).multiplyScalar(0.5);
    const dir = toward.clone().sub(hand).normalize();
    tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    tool.position.copy(hand).addScaledVector(dir, -0.4);
  }

  /** Carries the jar in front of a figure's chest. */
  function carryJar(f: Figure, lift: number) {
    const fwd = new THREE.Vector3(Math.sin(f.root.rotation.y), 0, Math.cos(f.root.rotation.y));
    jar.group.position.copy(f.root.position).addScaledVector(fwd, 0.38);
    jar.group.position.y = lift;
    jar.group.rotation.y = f.root.rotation.y;
  }

  function stage(t: number): { set: StageSet; warmth: number; bloom: number } {
    const shotIndex = Math.max(0, SHOTS.findIndex((s) => t >= s.start && t < s.end));
    const shot = SHOTS[shotIndex === -1 ? SHOTS.length - 1 : shotIndex];
    const lt = t - shot.start;
    const name: SetName = shot.set;
    let keys: CamKey[] = [];
    let set: StageSet;
    let warmth = 0;
    let bloomStrength = 0.45;
    jar.group.rotation.set(0, 0, 0);

    if (name === "bazaar") {
      set = sets.bazaar;
      cast(set, [buyer, seller, ...extras.slice(0, 8)], []);
      const b = walkPath(lt, 1.4, 5.0, [-3.4, 0.1], [-0.55, 0]);
      const s = walkPath(lt, 1.7, 5.1, [3.2, -0.1], [0.55, 0]);
      buyer.place(b.x, b.z, Math.PI / 2);
      seller.place(s.x, s.z, -Math.PI / 2);
      const shake = pulse(lt, 5.5, 8.2, 0.5);
      const pump = Math.sin(lt * 10) * 0.07 * pulse(lt, 6.1, 7.5, 0.3);
      const hand: Arm = [0.95 + pump, -0.42, 0.35];
      buyer.pose({ walk: b.walk, walkAmt: b.walkAmt, armR: mixArm(REST, hand, shake), headPitch: 0.1 * pulse(lt, 7.4, 8.6, 0.3) });
      seller.pose({ walk: s.walk, walkAmt: s.walkAmt, armR: mixArm(REST, hand, shake), headPitch: 0.12 * pulse(lt, 7.5, 8.7, 0.3) });
      extras.slice(0, 8).forEach((e, i) => {
        const dir = i % 2 ? 1 : -1;
        const speed = 0.7 + (i % 3) * 0.15;
        const span = 30;
        const x = ((((i * 7.3 + dir * speed * t) % span) + span) % span) - span / 2;
        const z = -1.5 - (i % 3) * 0.4;
        const near = Math.abs(x) < 2.4;
        e.place(near ? x + dir * 4.8 : x, z, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        e.pose({ walk: (dir * speed * t) / 1.2 * Math.PI * 2 + i, walkAmt: 0.85, armL: i % 4 === 0 ? [0.6, 0.1, 1.2] : undefined });
      });
      keys = [
        { t: 0, pos: [-11.5, 3.0, 0.9], look: [0, 1.6, 0], fov: 46 },
        { t: 4.2, pos: [-4.6, 2.1, 2.5], look: [0, 1.4, 0], fov: 40 },
        { t: 9, pos: [-1.1, 1.65, 2.5], look: [0, 1.45, 0], fov: 34 },
      ];
      bloomStrength = 0.35;
    } else if (name === "grove") {
      const g = sets.grove;
      set = g;
      g.setNight(false);
      g.pit.position.set(0, 0.012, 0.85);
      const D = new THREE.Vector3(0, 0, 0.85);
      if (shotIndex === 1) {
        cast(g, [buyer], [jar.group, tool]);
        buyer.place(0, -0.05, 0);
        const period = 1.25;
        const digging = lt < 4.63;
        const u = digging ? (lt % period) / period : 0.7;
        const strikes = Math.min(4, Math.floor((lt + period * 0.3) / period));
        let fwd: number;
        let lean: number;
        let tip: THREE.Vector3;
        if (u < 0.55) {
          const k = u / 0.55;
          fwd = lerp(0.9, 2.5, Math.sin((k * Math.PI) / 2));
          lean = lerp(0.35, 0.05, k);
          tip = new THREE.Vector3(0, lerp(0.2, 3.0, k), lerp(0.85, -0.6, k));
        } else if (u < 0.7) {
          const k = (u - 0.55) / 0.15;
          fwd = lerp(2.5, 0.9, k * k);
          lean = lerp(0.05, 0.4, k);
          tip = new THREE.Vector3(0, lerp(3.0, 0.0, k * k), lerp(-0.6, 0.85, k));
        } else {
          const k = (u - 0.7) / 0.3;
          fwd = lerp(0.9, 0.9, k);
          lean = lerp(0.4, 0.35, k);
          tip = D.clone();
        }
        const after = smooth(4.8, 6.2, lt);
        const step = smooth(5.0, 6.0, lt);
        buyer.place(0, -0.05 - step * 0.45, 0);
        const arms: Arm = [fwd, -0.12, 0.25];
        buyer.pose({ lean: lerp(lean, 0.25, after), armL: mixArm(arms, [0.5, 0.2, 0.7], after), armR: mixArm(arms, [0.5, 0.2, 0.7], after), headPitch: 0.35 + after * 0.2, walk: step * Math.PI * 2, walkAmt: pulse(lt, 5.0, 6.0, 0.3) * 0.5 });
        if (lt < 4.9) holdHoe(tip);
        else {
          // The hoe slips from his hands and falls to the soil.
          const f = smooth(4.9, 5.5, lt);
          tool.position.set(-0.55, 0.02 + (1 - f) * 0.5, 0.55);
          tool.quaternion.setFromEuler(new THREE.Euler(0, 0.8, lerp(0.4, Math.PI / 2, f)));
        }
        const pitR = 0.12 + strikes * 0.1 + smooth(4.7, 6.0, lt) * 0.12;
        g.pit.scale.setScalar(pitR);
        g.pit.visible = lt > 0.8;
        g.mound.scale.set(0.3 + strikes * 0.2, (0.12 + strikes * 0.1) * 0.6, 0.3 + strikes * 0.15);
        jar.group.position.set(D.x, lerp(-0.8, -0.34, smooth(4.65, 6.4, lt)), D.z);
        jar.setState({ lid: 0, glow: 0.15 + 0.5 * pulse(lt, 4.7, 8, 0.6), lidFrom: new THREE.Vector3(0.0, -2, 0) });
        const shakeAmt = pulse(lt, 4.6, 5.0, 0.05) * 0.035;
        keys = [
          { t: 0, pos: [3.4, 1.7, 2.8], look: [0, 1.0, 0.3], fov: 38 },
          { t: 4.5, pos: [2.6, 1.45, 2.4], look: [0.1, 0.8, 0.5], fov: 36 },
          { t: 5.6, pos: [1.2, 1.6, 2.4], look: [0.05, 0.1, 0.85], fov: 32 },
          { t: 8, pos: [0.85, 1.45, 2.15], look: [0.0, 0.05, 0.85], fov: 28 },
        ];
        cameraFromKeys(keys, lt, camera);
        camera.position.x += Math.sin(lt * 90) * shakeAmt;
        camera.position.y += Math.cos(lt * 77) * shakeAmt;
        keys = [];
      } else {
        cast(g, [buyer], [jar.group, tool]);
        buyer.place(0, -0.45, 0);
        const k = smooth(0.2, 1.3, lt);
        // Open hands raised in awe, held well away from the jar: he touches nothing.
        const awe: Arm = [0.75, -0.5, 1.75];
        const rest: Arm = [0.6, -0.48, 1.85];
        const handsK = smooth(1.6, 3.0, lt);
        buyer.pose({ kneel: k, lean: 0.15 * k, armL: mixArm(mixArm(REST, awe, k), rest, handsK), armR: mixArm(mixArm(REST, awe, k), rest, handsK), headPitch: 0.45 * k });
        tool.position.set(-0.55, 0.02, 0.55);
        tool.quaternion.setFromEuler(new THREE.Euler(0, 0.8, Math.PI / 2));
        g.pit.scale.setScalar(0.64);
        g.mound.scale.set(1.1, 0.5, 0.9);
        jar.group.position.set(D.x, -0.34, D.z);
        jar.setState({ lid: 0, glow: 0.45, lidFrom: new THREE.Vector3(0.0, -2, 0) });
        keys = [
          { t: 0, pos: [-1.5, 1.25, -0.9], look: [0.15, 0.35, 0.85], fov: 34 },
          { t: 1.6, pos: [-2.2, 1.6, -1.4], look: [0.1, 0.4, 0.7], fov: 36 },
          { t: 5, pos: [-3.2, 9.5, 7.5], look: [0, 0, 0.5], fov: 46 },
        ];
      }
      warmth = 0.5;
    } else if (name === "night") {
      const g = sets.grove;
      set = g;
      g.setNight(true);
      cast(g, [buyer], [jar.group, tool]);
      buyer.place(-0.65, 0.85, Math.PI / 2);
      jar.group.position.set(0.05, 0, 0.85);
      const lidK = smooth(6.0, 6.9, lt);
      const reach = pulse(lt, 5.7, 7.1, 0.4);
      const shake = pulse(lt, 4.5, 5.8, 0.25);
      buyer.pose({
        sit: 1,
        lean: 0.12 + reach * 0.2,
        headYaw: Math.sin((lt - 4.5) * 9) * 0.42 * shake,
        headPitch: 0.25 + 0.15 * smooth(7, 8, lt),
        armR: mixArm([0.5, 0.15, 0.9], [1.05, -0.35, 0.15], reach),
        armL: [0.45, 0.1, 0.95],
      });
      const handPos = buyer.handWorld("R").sub(jar.group.position);
      void handPos;
      jar.setState({ lid: lidK, glow: lerp(1.3, 0.0, lidK) + 0.25, spill: true, lidFrom: new THREE.Vector3(-0.35, 0.02, 0.3) });
      tool.position.set(-0.55, 0.02, 1.75);
      tool.quaternion.setFromEuler(new THREE.Euler(0, 0.2, Math.PI / 2));
      g.pit.scale.setScalar(0.64);
      g.pit.position.set(0, 0.012, 1.95);
      g.mound.scale.set(1.1, 0.5, 0.9);
      keys = [
        { t: 0, pos: [2.4, 0.95, 3.2], look: [-0.25, 0.6, 0.8], fov: 36 },
        { t: 4.4, pos: [1.5, 0.9, 2.2], look: [-0.3, 0.75, 0.85], fov: 32 },
        { t: 6.2, pos: [1.4, 0.95, 2.0], look: [-0.15, 0.6, 0.85], fov: 30 },
        { t: 8, pos: [2.8, 2.0, 4.6], look: [-1.5, 3.2, -4], fov: 40 },
      ];
      bloomStrength = 0.5;
    } else if (name === "lane") {
      set = sets.lane;
      cast(set, [buyer, seller], [jar.group]);
      if (shotIndex === 4) {
        const b = walkPath(lt, 0.2, 3.7, [0.15, 4.0], [0.05, -5.15], 1.1);
        buyer.place(b.x, b.z, Math.PI);
        const down = smooth(3.8, 4.5, lt);
        const up = smooth(4.5, 5.1, lt);
        const offer = smooth(5.0, 5.7, lt);
        const carry: Arm = [0.95, -0.18, 0.95];
        buyer.pose({
          walk: b.walk,
          walkAmt: b.walkAmt * 0.8,
          kneel: down * (1 - up) * 0.55,
          lean: down * (1 - up) * 0.3,
          armL: mixArm(mixArm(carry, [0.7, -0.1, 0.4], down), REST, up),
          armR: mixArm(mixArm(mixArm(carry, [0.7, -0.1, 0.4], down), REST, up), [0.75, 0.25, 0.15], offer),
        });
        if (lt < 3.8) carryJar(buyer, 0.82);
        else {
          carryJar(buyer, lerp(0.82, 0, down));
          const fwd = new THREE.Vector3(0, 0, -1);
          jar.group.position.set(0.05, lerp(0.82, 0, down), -5.15).addScaledVector(fwd, 0.55);
          if (lt > 4.5) jar.group.position.set(0.05, 0, -5.7);
        }
        seller.place(0, -6.45, 0);
        seller.pose({ headPitch: 0.05, armL: [0.25, 0.05, 1.3], armR: [0.25, 0.05, 1.3] });
        keys = [
          { t: 0, pos: [1.7, 1.6, -3.6], look: [0, 1.2, 2.5], fov: 40 },
          { t: 3.6, pos: [2.0, 1.55, -3.4], look: [0, 1.1, -5.0], fov: 38 },
          { t: 7, pos: [2.5, 1.5, -4.0], look: [0, 1.15, -5.8], fov: 34 },
        ];
      } else {
        buyer.place(0.05, -5.15, Math.PI);
        buyer.pose({ armR: [0.75, 0.25, 0.15] });
        jar.group.position.set(0.05, 0, -5.7);
        const back = smooth(0.2, 1.0, lt);
        seller.place(0, -6.45 - back * 0.4, 0);
        const no = pulse(lt, 0.3, 2.4, 0.4);
        const gesture = smooth(2.4, 3.0, lt);
        seller.pose({
          walk: back * Math.PI * 1.4,
          walkAmt: pulse(lt, 0.2, 1.0, 0.2) * 0.4,
          headYaw: Math.sin(lt * 8) * 0.3 * pulse(lt, 0.8, 2.0, 0.3),
          armL: mixArm(mixArm([0.25, 0.05, 1.3], [1.15, 0.3, 1.35], no), [0.7, 0.35, 0.2], gesture),
          armR: mixArm([0.25, 0.05, 1.3], [1.15, 0.3, 1.35], no),
        });
        keys = [
          { t: 0, pos: [-0.75, 1.75, -4.3], look: [0.1, 1.4, -6.8], fov: 34 },
          { t: 4.5, pos: [-0.65, 1.7, -4.6], look: [0.1, 1.35, -6.9], fov: 31 },
        ];
      }
      jar.setState({ lid: 1, glow: 0 });
      warmth = 0.6;
    } else if (name === "majlis") {
      const m = sets.majlis;
      set = m;
      cast(m, [buyer, seller, elder, son, daughter], [jar.group]);
      elder.place(0, -3.35, 0, 0.18);
      buyer.place(-0.8, -1.35, Math.PI);
      seller.place(0.8, -1.35, Math.PI);
      jar.group.position.set(0, 0, -2.2);
      jar.setState({ lid: 1, glow: 0 });
      const kneelArms: Arm = [0.35, 0.05, 1.0];
      if (shotIndex === 6) {
        const nod = Math.sin(lt * 2.2) * 0.08 * smooth(4.5, 5.5, lt);
        elder.pose({ sit: 1, headPitch: 0.08 + nod, armL: [0.4, 0.15, 1.1], armR: [0.4, 0.15, 1.1] });
        buyer.pose({ kneel: 1, armL: kneelArms, armR: mixArm(kneelArms, [0.7, -0.1, 0.4], pulse(lt, 1.5, 4.2, 0.5)), headPitch: 0.05 });
        seller.pose({ kneel: 1, armL: kneelArms, armR: kneelArms, headPitch: 0.1 });
        son.root.visible = daughter.root.visible = false;
        keys = [
          { t: 0, pos: [0, 1.75, 6.0], look: [0, 1.1, -3], fov: 44 },
          { t: 4.8, pos: [2.7, 1.45, 0.7], look: [0, 0.85, -2.6], fov: 40 },
          { t: 6.0, pos: [0.3, 1.3, -2.3], look: [0, 1.0, -3.35], fov: 40 },
          { t: 9.5, pos: [0.2, 1.25, -2.55], look: [0, 1.02, -3.35], fov: 36 },
        ];
      } else if (shotIndex === 7) {
        const ask = pulse(lt, 0.2, 2.6, 0.5);
        elder.pose({ sit: 1, headPitch: 0.05, armL: [0.4, 0.15, 1.1], armR: mixArm([0.4, 0.15, 1.1], [0.85, 0.35, 0.55], ask) });
        const look = pulse(lt, 2.4, 4.8, 0.5);
        buyer.pose({ kneel: 1, armL: kneelArms, armR: kneelArms, headYaw: look * 0.9 });
        seller.pose({ kneel: 1, armL: kneelArms, armR: kneelArms, headYaw: -look * 0.9 });
        const s = walkPath(lt, 1.6, 4.6, [-1.2, 4.6], [-0.8, -0.35], 1.2);
        const d = walkPath(lt, 1.9, 4.9, [1.2, 4.6], [0.8, -0.35], 1.1);
        son.place(s.x, s.z, lt > 4.6 ? Math.PI : s.face);
        daughter.place(d.x, d.z, lt > 4.9 ? Math.PI : d.face);
        son.pose({ walk: s.walk, walkAmt: s.walkAmt, armL: [0.2, 0.05, 0.6], armR: [0.2, 0.05, 0.6] });
        daughter.pose({ walk: d.walk, walkAmt: d.walkAmt * 0.8, armL: [0.45, -0.25, 1.4], armR: [0.45, -0.25, 1.4], headPitch: 0.15 });
        keys = [
          { t: 0, pos: [-3.6, 2.0, -3.4], look: [0, 1.0, -0.6], fov: 42 },
          { t: 6, pos: [-3.2, 1.9, -2.6], look: [0, 1.1, -0.4], fov: 40 },
        ];
      } else {
        const bless = pulse(lt, 0.4, 3.6, 0.6);
        const open = smooth(3.4, 4.2, lt);
        elder.pose({ sit: 1, headPitch: -0.05, armL: mixArm([0.4, 0.15, 1.1], [0.7, 0.5, 0.3], open), armR: mixArm(mixArm([0.4, 0.15, 1.1], [2.5, 0.15, 0.35], bless), [0.7, 0.5, 0.3], open) });
        buyer.pose({ kneel: 1, armL: kneelArms, armR: kneelArms });
        seller.pose({ kneel: 1, armL: kneelArms, armR: kneelArms });
        son.place(-0.8, -0.35, Math.PI);
        daughter.place(0.8, -0.35, Math.PI);
        son.pose({ armL: [0.2, 0.05, 0.6], armR: [0.2, 0.05, 0.6], headYaw: 0.3 * smooth(2, 3, lt) });
        daughter.pose({ armL: [0.45, -0.25, 1.4], armR: [0.45, -0.25, 1.4], headPitch: 0.15, headYaw: -0.3 * smooth(2.2, 3.2, lt) });
        jar.setState({ lid: 1, glow: 0.4 * smooth(1, 3, lt) });
        keys = [
          { t: 0, pos: [0, 1.25, -0.9], look: [0, 1.15, -3.4], fov: 38 },
          { t: 5, pos: [0, 1.2, -1.7], look: [0, 1.2, -3.4], fov: 32 },
        ];
      }
      warmth = 0.7;
      bloomStrength = 0.5;
    } else {
      const c = sets.courtyard;
      set = c;
      const guests = extras.slice(0, 9);
      const poor = extras.slice(9, 12);
      cast(c, [buyer, seller, elder, groom, bride, ...guests, ...poor], [jar.group, ...coins]);
      const glow = smooth(0, 3.5, lt);
      c.lanternGlass.forEach((g, i) => (g.emissiveIntensity = 4 * smooth(i * 0.05, i * 0.05 + 0.6, lt * 1.2) * (0.9 + 0.1 * Math.sin(t * 6 + i))));
      c.lights.forEach((l) => (l.intensity = 9 * glow));
      c.embers.update(t, glow * 0.9);
      groom.place(-0.38, 0, 0.15);
      bride.place(0.38, 0, -0.15);
      const holdHands = smooth(1.5, 2.5, lt);
      groom.pose({ armL: mixArm(REST, [0.35, -0.35, 0.4], holdHands), headYaw: 0.25 * holdHands });
      bride.pose({ armR: mixArm(REST, [0.35, -0.35, 0.4], holdHands), armL: [0.4, -0.2, 1.3], headYaw: -0.25 * holdHands, headPitch: 0.1 });
      elder.place(0, -1.2, 0);
      elder.pose({ armL: [0.5, 0.4, 0.4], armR: [0.5, 0.4, 0.4] });
      guests.forEach((gst, i) => {
        const a = Math.PI * (1.08 + (i / (guests.length - 1)) * 0.84);
        const r = 2.6 + (i % 2) * 0.7;
        gst.place(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.75 - 0.2, 0);
        gst.face(0, 0);
        const clap = Math.sin(t * 9 + i) * 0.12;
        gst.pose({ armL: [0.95, -0.25 + clap, 1.4], armR: [0.95, -0.25 + clap, 1.4] });
      });
      // Charity table: the fathers share the gold with those in need.
      jar.group.position.set(4.1, 0, 1.6);
      jar.setState({ lid: 0, glow: 1.6, spill: true });
      buyer.place(3.2, 1.6, 0);
      seller.place(5.0, 1.1, 0);
      const give = (k: number) => Math.max(0, Math.sin(Math.min(1, Math.max(0, k)) * Math.PI));
      const g1 = give((lt - 6.5) / 1.6) + give((lt - 9.5) / 1.6);
      const g2 = give((lt - 8.0) / 1.6) + give((lt - 11.0) / 1.6);
      buyer.pose({ armR: mixArm(REST, [1.05, 0.05, 0.2], g1), armL: [0.2, 0.05, 0.4] });
      seller.pose({ armR: mixArm(REST, [1.05, 0.05, 0.2], g2) });
      poor[0].place(3.8, 2.85, 0);
      poor[1].place(5.75, 2.0, 0);
      poor[2].place(4.9, 3.3, 0);
      buyer.face(3.8, 2.85);
      seller.face(5.75, 2.0);
      poor[0].face(3.2, 1.6);
      poor[1].face(5.0, 1.1);
      poor[2].face(4.1, 1.6);
      poor[0].pose({ armR: mixArm(REST, [0.95, -0.1, 0.5], g1), armL: mixArm(REST, [0.95, -0.1, 0.5], g1) });
      poor[1].pose({ armR: mixArm(REST, [0.95, -0.1, 0.5], g2), armL: mixArm(REST, [0.95, -0.1, 0.5], g2) });
      poor[2].pose({ armL: [0.5, 0.1, 1.0], headPitch: 0.1 });
      const coinTo = (c0: THREE.Mesh, from: Figure, to: Figure, k: number) => {
        c0.visible = k > 0.05 && k < 0.95;
        const a = from.handWorld("R");
        const b = to.handWorld("R");
        c0.position.lerpVectors(a, b, k);
        c0.position.y += Math.sin(k * Math.PI) * 0.25;
        c0.rotation.set(t * 6, t * 4, 0);
      };
      const k1 = ((lt - 6.5) % 3) / 1.6;
      const k2 = ((lt - 8.0) % 3) / 1.6;
      coinTo(coins[0], buyer, poor[0], lt > 6.5 && lt < 11.5 ? clamp01(k1) : 0);
      coinTo(coins[1], seller, poor[1], lt > 8.0 && lt < 13 ? clamp01(k2) : 0);
      coins[2].visible = false;
      keys = [
        { t: 0, pos: [0, 9.5, 11], look: [0, 1.5, 0], fov: 44 },
        { t: 5.4, pos: [0.2, 1.9, 4.4], look: [0, 1.35, 0], fov: 36 },
        { t: 8.0, pos: [1.4, 1.9, 5.6], look: [4.4, 1.0, 2.1], fov: 40 },
        { t: 11.6, pos: [2.0, 1.75, 5.2], look: [4.4, 1.0, 2.1], fov: 36 },
        { t: 16, pos: [0.5, 7.5, 13], look: [0, 3.8, 0], fov: 46 },
      ];
      bloomStrength = 0.85;
      warmth = 0.4;
    }

    if (keys.length) cameraFromKeys(keys, lt, camera);
    set.update(t, camera);
    return { set, warmth, bloom: bloomStrength };
  }

  function renderAt(time: number) {
    const t = Math.min(DURATION - 1 / FPS, Math.max(0, time));
    const { set, warmth, bloom: strength } = stage(t);
    renderPass.scene = set.scene;
    bloom.strength = strength;
    grade.uniforms.fade.value = cutFade(t);
    grade.uniforms.time.value = t;
    grade.uniforms.warmth.value = warmth;
    composer.render();
  }

  const ready = (async () => {
    await Promise.resolve();
    for (const s of SHOTS) {
      stage((s.start + s.end) / 2);
      const st = s.set === "night" ? sets.grove : sets[s.set as keyof typeof sets];
      renderer.compile(st.scene, camera);
    }
    renderAt(0);
  })();

  return {
    ready,
    renderAt,
    dispose() {
      composer.dispose();
      renderer.dispose();
    },
  };
}

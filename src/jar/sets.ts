import * as THREE from "three";
import { archShape, cushion, dallahTray, facade, lantern, oliveTree, spiceStall } from "./props";
import { carpetTexture, plasterTexture, sandTexture, soilTexture, tileTexture, woodTexture } from "./textures";
import { mulberry32, shadowed, std } from "./util";

export interface SkyParams {
  top: number;
  horizon: number;
  bottom: number;
  sunDir: THREE.Vector3;
  sunColor: number;
  sunSize: number;
  stars: number;
}

/** Gradient sky dome with a sun disc and optional stars. */
export function skyDome(p: SkyParams): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(p.top) },
      horizon: { value: new THREE.Color(p.horizon) },
      bottom: { value: new THREE.Color(p.bottom) },
      sunDir: { value: p.sunDir.clone().normalize() },
      sunColor: { value: new THREE.Color(p.sunColor) },
      sunSize: { value: p.sunSize },
      stars: { value: p.stars },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize( position );
        vec4 c = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        gl_Position = c.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 top, horizon, bottom, sunDir, sunColor;
      uniform float sunSize, stars;
      varying vec3 vDir;
      float h( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
      void main() {
        vec3 d = normalize( vDir );
        vec3 col = mix( horizon, top, pow( clamp( d.y, 0.0, 1.0 ), 0.55 ) );
        col = mix( bottom, col, smoothstep( -0.2, 0.02, d.y ) );
        float sd = max( dot( d, sunDir ), 0.0 );
        col += sunColor * ( pow( sd, 12.0 ) * 0.5 + pow( sd, 90.0 ) * 0.8 );
        col += sunColor * 6.0 * smoothstep( 1.0 - sunSize, 1.0 - sunSize * 0.6, sd );
        if ( stars > 0.0 && d.y > 0.0 ) {
          vec3 g = floor( d * 260.0 );
          float s = step( 0.9965, h( g ) ) * ( 0.5 + 0.5 * h( g + 3.1 ) );
          col += vec3( 0.9, 0.92, 1.0 ) * s * stars * 2.5 * smoothstep( 0.0, 0.25, d.y );
        }
        gl_FragColor = vec4( col, 1.0 );
      }
    `,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/** A crescent moon drawn on a camera-facing quad. */
export function crescentMoon(power = 5): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float disc = smoothstep( 0.5, 0.47, length( p ) );
        float bite = smoothstep( 0.44, 0.41, length( p - vec2( 0.2, 0.12 ) ) );
        float moon = disc * ( 1.0 - bite );
        float halo = exp( -length( p ) * 3.2 ) * 0.35;
        vec3 c = vec3( 1.0, 0.95, 0.8 ) * moon * ${power.toFixed(1)} + vec3( 0.6, 0.7, 1.0 ) * halo;
        gl_FragColor = vec4( c, clamp( moon + halo, 0.0, 1.0 ) );
      }
    `,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.renderOrder = -5;
  return m;
}

/** Fake volumetric sunbeam: an additive cone that fades along and across. */
export function lightShaft(length: number, radius: number, color: number, strength: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius * 0.6, radius, length, 24, 1, true);
  geo.translate(0, -length / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4( position, 1.0 );
        vN = normalize( normalMatrix * normal );
        vV = normalize( -mv.xyz );
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float strength, time;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow( abs( dot( vN, vV ) ), 2.0 );
        float along = smoothstep( 0.0, 0.25, vUv.y ) * smoothstep( 1.0, 0.7, vUv.y );
        float flicker = 0.85 + 0.15 * sin( vUv.x * 40.0 + time * 0.6 );
        gl_FragColor = vec4( color * edge * along * strength * flicker, 1.0 );
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 5;
  return m;
}

/** Drifting dust motes (or embers) as additive points, animated from time. */
export class Motes {
  readonly points: THREE.Points;
  private uniforms = { time: { value: 0 }, intensity: { value: 1 } };
  constructor(count: number, center: THREE.Vector3, size: THREE.Vector3, color: number, rise = 0.05, px = 4) {
    const rnd = mulberry32(count + Math.round(center.x * 10));
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = center.x + (rnd() - 0.5) * size.x;
      pos[i * 3 + 1] = center.y + (rnd() - 0.5) * size.y;
      pos[i * 3 + 2] = center.z + (rnd() - 0.5) * size.z;
      seed[i] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...this.uniforms, color: { value: new THREE.Color(color) }, rise: { value: rise }, height: { value: size.y }, base: { value: center.y - size.y / 2 }, px: { value: px } },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float time, rise, height, base, px;
        varying float vA;
        void main() {
          vec3 p = position;
          p.y = base + mod( p.y - base + time * rise * ( 0.5 + seed ), height );
          p.x += sin( time * 0.4 + seed * 30.0 ) * 0.25;
          p.z += cos( time * 0.33 + seed * 20.0 ) * 0.25;
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp( px * ( 0.5 + seed ) * 8.0 / -mv.z, 1.0, 14.0 );
          vA = 0.5 + 0.5 * sin( time * ( 1.0 + seed * 2.0 ) + seed * 50.0 );
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform float intensity;
        varying float vA;
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float d = dot( c, c );
          if ( d > 1.0 ) discard;
          gl_FragColor = vec4( color * exp( -d * 4.0 ) * vA * intensity, 1.0 );
        }
      `,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    (mat.uniforms as Record<string, THREE.IUniform>).time = this.uniforms.time;
    (mat.uniforms as Record<string, THREE.IUniform>).intensity = this.uniforms.intensity;
  }
  update(t: number, intensity = 1) {
    this.uniforms.time.value = t;
    this.uniforms.intensity.value = intensity;
  }
}

export interface StageSet {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  sky: THREE.Mesh;
  update(t: number, camera: THREE.Camera): void;
}

function baseScene(fog: number, near: number, far: number): THREE.Scene {
  const s = new THREE.Scene();
  s.fog = new THREE.Fog(fog, near, far);
  return s;
}

function sunLight(color: number, intensity: number, dir: THREE.Vector3, center: THREE.Vector3, extent: number): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.copy(center).addScaledVector(dir.clone().normalize(), 40);
  l.target.position.copy(center);
  l.castShadow = true;
  l.shadow.mapSize.set(2048, 2048);
  const c = l.shadow.camera;
  c.left = c.bottom = -extent;
  c.right = c.top = extent;
  c.near = 1;
  c.far = 90;
  l.shadow.bias = -0.0006;
  l.shadow.normalBias = 0.03;
  l.shadow.radius = 4;
  return l;
}

function ground(size: number, tex: THREE.Texture, color = 0xffffff): THREE.Mesh {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), std(color, { map: tex, roughness: 1 }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  return g;
}

// ---------------------------------------------------------------- bazaar

export function buildBazaar(): StageSet & { extras: THREE.Group } {
  const scene = baseScene(0xe9cfa4, 18, 70);
  const sunDir = new THREE.Vector3(-0.45, 0.8, 0.4);
  const sky = skyDome({ top: 0x5d93d6, horizon: 0xf4dcae, bottom: 0xc9a77a, sunDir, sunColor: 0xfff0d0, sunSize: 0.0012, stars: 0 });
  scene.add(sky);
  scene.add(ground(90, sandTexture()));
  const sun = sunLight(0xfff0d6, 3.4, sunDir, new THREE.Vector3(0, 0, 0), 16);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe0ff, 0xc89a62, 0.9));
  const awnings: [string, string][] = [["#b8361e", "#f2e3c4"], ["#2f6f7a", "#f2e3c4"], ["#d9a23a", "#7a1f2b"], ["#3f5d8a", "#e8d8b0"], ["#6f8a2e", "#f2e3c4"]];
  let k = 0;
  for (const side of [-1, 1]) {
    for (let x = -14; x <= 14; x += 4.2) {
      const st = spiceStall(17 + k * 3, awnings[k % awnings.length]);
      st.position.set(x + (side > 0 ? 1.6 : 0), 0, side * 3.4);
      st.rotation.y = side > 0 ? Math.PI : 0;
      scene.add(st);
      const f = facade(4.2, 5 + ((k * 7) % 3), 2, 30 + k, ["#e7d3b1", "#e2c49a", "#ead9bd", "#d9b88c"][k % 4]);
      f.position.set(x + (side > 0 ? 1.6 : 0), 0, side * 5.6);
      f.rotation.y = side > 0 ? Math.PI : 0;
      scene.add(f);
      k++;
    }
  }
  // Strings of lanterns and bunting across the street.
  for (let x = -12; x <= 12; x += 6) {
    for (let i = 0; i < 5; i++) {
      const z = -3 + i * 1.5;
      const l = lantern(0.9);
      l.glass.emissiveIntensity = 0.9;
      l.group.position.set(x + Math.sin(i) * 0.3, 3.4 - Math.sin((i / 4) * Math.PI) * 0.45, z);
      scene.add(l.group);
    }
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 3.9, -4.2), new THREE.Vector3(x, 3.45, 0), new THREE.Vector3(x, 3.9, 4.2)]), 20, 0.01, 4),
      std(0x2a1a10),
    );
    scene.add(cable);
  }
  const extras = new THREE.Group();
  scene.add(extras);
  const shafts: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const s = lightShaft(9, 0.9 + (i % 2) * 0.4, 0xffd9a0, 0.16);
    s.position.set(-10 + i * 5.2, 8, (i % 2 ? -1 : 1.2));
    s.rotation.z = -0.5;
    s.rotation.x = 0.35;
    scene.add(s);
    shafts.push(s);
  }
  const motes = new Motes(900, new THREE.Vector3(0, 2.2, 0), new THREE.Vector3(26, 4, 7), 0xffe2b0, 0.08, 3);
  scene.add(motes.points);
  return {
    scene,
    sun,
    sky,
    extras,
    update(t, camera) {
      sky.position.copy(camera.position);
      motes.update(t, 0.5);
      shafts.forEach((s) => ((s.material as THREE.ShaderMaterial).uniforms.time.value = t));
    },
  };
}

// ---------------------------------------------------------------- olive grove (day and night)

export interface GroveSet extends StageSet {
  setNight(night: boolean): void;
  moon: THREE.Mesh;
  pit: THREE.Mesh;
  mound: THREE.Mesh;
}

export function buildGrove(): GroveSet {
  const scene = baseScene(0xe8d6b2, 14, 75);
  const daySun = new THREE.Vector3(0.75, 0.32, 0.45);
  const nightDir = new THREE.Vector3(-0.35, 0.55, -0.75);
  const skyDay = skyDome({ top: 0x6c9fd8, horizon: 0xf6d6a2, bottom: 0xb89a70, sunDir: daySun, sunColor: 0xffe0a8, sunSize: 0.0016, stars: 0 });
  const skyNight = skyDome({ top: 0x040814, horizon: 0x142446, bottom: 0x05060a, sunDir: nightDir, sunColor: 0x000000, sunSize: 0.0001, stars: 1 });
  scene.add(skyDay, skyNight);
  scene.add(ground(140, soilTexture()));
  const sun = sunLight(0xffe0b0, 3.0, daySun, new THREE.Vector3(0, 0, 0), 14);
  const moonLight = sunLight(0x8fa8ff, 0.7, nightDir, new THREE.Vector3(0, 0, 0), 14);
  const hemiDay = new THREE.HemisphereLight(0xcfe0ff, 0x8a6a48, 0.75);
  const hemiNight = new THREE.HemisphereLight(0x22325a, 0x0a0806, 0.5);
  scene.add(sun, sun.target, moonLight, moonLight.target, hemiDay, hemiNight);
  const rnd = mulberry32(404);
  for (let x = -21; x <= 21; x += 5.6) {
    for (let z = -26; z <= 14; z += 5.6) {
      const px = x + (rnd() - 0.5) * 1.6;
      const pz = z + (rnd() - 0.5) * 1.6;
      if (Math.hypot(px, pz - 0.8) < 3.2) continue;
      const tree = oliveTree(Math.floor(rnd() * 1e6), 0.85 + rnd() * 0.4);
      tree.position.set(px, 0, pz);
      tree.rotation.y = rnd() * Math.PI * 2;
      scene.add(tree);
    }
  }
  const ancient = oliveTree(9, 1.35);
  ancient.position.set(1.9, 0, -1.1);
  scene.add(ancient);
  // Dry-stone wall and distant hills.
  const stone = std(0xb3a58c, { roughness: 1, flatShading: true });
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + rnd() * 0.2, 0), stone);
    s.position.set(-24 + i * 0.7, 0.25 + (i % 2) * 0.3, -30 + (rnd() - 0.5) * 0.3);
    s.castShadow = s.receiveShadow = true;
    scene.add(s);
  }
  const hillMat = std(0x9a8a62, { roughness: 1, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const h = new THREE.Mesh(new THREE.IcosahedronGeometry(22 + rnd() * 10, 1), hillMat);
    h.scale.y = 0.35;
    h.position.set(-80 + i * 24, -3, -70 - rnd() * 20);
    scene.add(h);
  }
  const pit = new THREE.Mesh(new THREE.CircleGeometry(1, 32), std(0x2a1a0e, { roughness: 1 }));
  pit.rotation.x = -Math.PI / 2;
  pit.position.set(0, 0.012, 0.85);
  pit.receiveShadow = true;
  scene.add(pit);
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x6a4c30, { roughness: 1, flatShading: true }));
  mound.position.set(0.85, 0, 1.25);
  mound.scale.set(1, 0.4, 0.8);
  shadowed(mound);
  scene.add(mound);
  const moon = crescentMoon();
  moon.scale.setScalar(26);
  scene.add(moon);
  const fireflies = new Motes(160, new THREE.Vector3(0, 1.2, 0), new THREE.Vector3(20, 2.2, 16), 0xffd27a, 0.02, 4);
  scene.add(fireflies.points);
  const motes = new Motes(500, new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(14, 3, 10), 0xffe6b8, 0.05, 3);
  scene.add(motes.points);
  let night = false;
  return {
    scene,
    sun,
    sky: skyDay,
    moon,
    pit,
    mound,
    setNight(n) {
      night = n;
      skyDay.visible = !n;
      skyNight.visible = n;
      sun.visible = !n;
      hemiDay.visible = !n;
      moonLight.visible = n;
      hemiNight.visible = n;
      moon.visible = n;
      fireflies.points.visible = n;
      motes.points.visible = !n;
      (scene.fog as THREE.Fog).color.set(n ? 0x0a1224 : 0xe8d6b2);
      (scene.fog as THREE.Fog).near = n ? 10 : 14;
      (scene.fog as THREE.Fog).far = n ? 55 : 75;
    },
    update(t, camera) {
      skyDay.position.copy(camera.position);
      skyNight.position.copy(camera.position);
      moon.position.copy(camera.position).addScaledVector(nightDir.clone().normalize(), 300);
      moon.lookAt(camera.position);
      fireflies.update(t, night ? 1.2 : 0);
      motes.update(t, 0.45);
    },
  };
}

// ---------------------------------------------------------------- lane at sunrise

export function buildLane(): StageSet {
  const scene = baseScene(0xf0b48a, 10, 60);
  const sunDir = new THREE.Vector3(0.18, 0.16, 1);
  const sky = skyDome({ top: 0x6a7fb8, horizon: 0xffb07a, bottom: 0xa87a62, sunDir, sunColor: 0xffc890, sunSize: 0.002, stars: 0 });
  scene.add(sky);
  scene.add(ground(80, sandTexture(), 0xe8d0b0));
  const sun = sunLight(0xffb27a, 3.2, sunDir, new THREE.Vector3(0, 0, -3), 12);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xb8a8e0, 0x8a6048, 0.65));
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const f = facade(4, 4.5 + ((i + (side > 0 ? 1 : 0)) % 3) * 0.8, 3, 60 + i * 2 + (side > 0 ? 1 : 0), ["#ecd5b4", "#e2c29c", "#f0dfc4"][i % 3]);
      f.position.set(side * 4.2, 0, 6 - i * 4.2);
      f.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(f);
    }
  }
  // The seller's house at the end of the lane: a wall with a wooden double door.
  const house = facade(7, 5.5, 3, 77, "#efd9b6");
  house.position.set(0, 0, -9.2);
  scene.add(house);
  const wood = std(0xffffff, { map: woodTexture() });
  const door = new THREE.Mesh(new THREE.ShapeGeometry(archShape(1.5, 2.6, false), 12), wood);
  door.position.set(0, 0.32, -7.69);
  scene.add(door);
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.7), std(0xcdb48c));
  step.position.set(0, 0.08, -7.4);
  step.castShadow = step.receiveShadow = true;
  scene.add(step);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.5), std(0xd8c09a));
  step2.position.set(0, 0.24, -7.55);
  step2.castShadow = step2.receiveShadow = true;
  scene.add(step2);
  const pots = std(0xa9552f);
  for (const x of [-1.6, 1.6]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.55, 16), pots);
    pot.position.set(x, 0.28, -7.2);
    scene.add(shadowed(pot));
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), std(0x5f7a3a, { flatShading: true }));
    plant.position.set(x, 0.85, -7.2);
    scene.add(shadowed(plant));
  }
  const motes = new Motes(400, new THREE.Vector3(0, 1.8, -2), new THREE.Vector3(6, 3, 14), 0xffd0a0, 0.05, 3);
  scene.add(motes.points);
  return {
    scene,
    sun,
    sky,
    update(t, camera) {
      sky.position.copy(camera.position);
      motes.update(t, 0.6);
    },
  };
}

// ---------------------------------------------------------------- majlis

export function buildMajlis(): StageSet & { lamp: THREE.MeshStandardMaterial[] } {
  const scene = baseScene(0x3a2a1c, 16, 40);
  const sunDir = new THREE.Vector3(-1, 0.75, 0.25);
  const sky = skyDome({ top: 0x6a9ad8, horizon: 0xf6dcae, bottom: 0xc9a77a, sunDir, sunColor: 0xfff0d0, sunSize: 0.001, stars: 0 });
  scene.add(sky);
  const W = 12;
  const D = 10;
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.2), std(0xffffff, { map: carpetTexture("#7a1f2b", "#1f2a4a", "#d9a23a"), roughness: 1 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.01, -1.9);
  carpet.receiveShadow = true;
  scene.add(carpet);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(0xffffff, { map: plasterTexture("#c9ad84", 3), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wallMat = std(0xffffff, { map: plasterTexture("#ead7b8", 5), side: THREE.DoubleSide });
  // Left wall with three arched window openings letting sunlight in.
  const left = new THREE.Shape();
  left.moveTo(-D / 2, 0);
  left.lineTo(D / 2, 0);
  left.lineTo(D / 2, 5);
  left.lineTo(-D / 2, 5);
  left.closePath();
  for (const z of [-3, 0, 3]) {
    const hole = archShape(1.3, 2.6, true);
    const pts = hole.getPoints(16).map((p) => new THREE.Vector2(p.x + z, p.y + 1.0));
    left.holes.push(new THREE.Path(pts));
  }
  const leftWall = new THREE.Mesh(new THREE.ShapeGeometry(left, 16), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-W / 2, 0, 0);
  shadowed(leftWall);
  scene.add(leftWall);
  const solid = (w: number, h: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, h / 2, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    m.castShadow = true;
    scene.add(m);
  };
  solid(W, 5, 0, -D / 2, 0);
  solid(D, 5, W / 2, 0, -Math.PI / 2);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(0x8a6a48, { map: woodTexture(), side: THREE.DoubleSide }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 5;
  ceiling.castShadow = true;
  scene.add(ceiling);
  // Front wall with an entrance arch.
  const front = new THREE.Shape();
  front.moveTo(-W / 2, 0);
  front.lineTo(W / 2, 0);
  front.lineTo(W / 2, 5);
  front.lineTo(-W / 2, 5);
  front.closePath();
  front.holes.push(new THREE.Path(archShape(2.2, 3.4, true).getPoints(16)));
  const frontWall = new THREE.Mesh(new THREE.ShapeGeometry(front, 16), wallMat);
  frontWall.position.set(0, 0, D / 2);
  shadowed(frontWall);
  scene.add(frontWall);
  const colors = [0x7a1f2b, 0x2f5f6a, 0xc9963c, 0x5a2a4a];
  for (let i = 0; i < 7; i++) {
    const c = cushion(colors[i % colors.length], 1.25);
    c.position.set(-3.8 + i * 1.27, 0.11, -4.55);
    scene.add(c);
    const back = cushion(colors[(i + 1) % colors.length], 1.2);
    back.rotation.x = Math.PI / 2 - 0.15;
    back.position.set(-3.8 + i * 1.27, 0.5, -4.85);
    scene.add(back);
  }
  const seat = cushion(0x7a1f2b, 1.3);
  seat.position.set(0, 0.11, -3.35);
  scene.add(seat);
  const tray = dallahTray();
  tray.position.set(1.05, 0.02, -2.9);
  scene.add(tray);
  const sun = sunLight(0xfff0d0, 4.2, sunDir, new THREE.Vector3(-1, 0, -1), 9);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xffe2c0, 0x6a4a30, 0.55));
  const bounce = new THREE.PointLight(0xffc890, 6, 14, 1.5);
  bounce.position.set(0, 3, -1);
  scene.add(bounce);
  const lamps: THREE.MeshStandardMaterial[] = [];
  for (const [x, z] of [[-2.5, -1], [2.5, -1], [0, 1.5]]) {
    const l = lantern(1.4);
    l.group.position.set(x, 3.6, z);
    l.glass.emissiveIntensity = 1.5;
    lamps.push(l.glass);
    scene.add(l.group);
  }
  const shafts: THREE.Mesh[] = [];
  for (const z of [-3, 0, 3]) {
    const s = lightShaft(7, 0.85, 0xffe0a8, 0.22);
    s.position.set(-W / 2 + 0.1, 3.0, z);
    s.rotation.z = Math.PI / 2 - 0.62;
    s.rotation.y = -0.2;
    scene.add(s);
    shafts.push(s);
  }
  const motes = new Motes(600, new THREE.Vector3(-2.5, 1.6, 0), new THREE.Vector3(6, 3, 8), 0xfff0c8, 0.03, 3);
  scene.add(motes.points);
  return {
    scene,
    sun,
    sky,
    lamp: lamps,
    update(t, camera) {
      sky.position.copy(camera.position);
      motes.update(t, 0.7);
      shafts.forEach((s) => ((s.material as THREE.ShaderMaterial).uniforms.time.value = t));
    },
  };
}

// ---------------------------------------------------------------- wedding courtyard at night

export function buildCourtyard(): StageSet & { lanternGlass: THREE.MeshStandardMaterial[]; lights: THREE.PointLight[]; embers: Motes } {
  const scene = baseScene(0x0c1226, 16, 60);
  const moonDir = new THREE.Vector3(0.3, 0.6, -0.8);
  const sky = skyDome({ top: 0x050a1a, horizon: 0x1c2a52, bottom: 0x06070c, sunDir: moonDir, sunColor: 0x000000, sunSize: 0.0001, stars: 1 });
  scene.add(sky);
  const moon = crescentMoon();
  moon.scale.setScalar(26);
  scene.add(moon);
  const floor = ground(60, tileTexture(), 0xffffff);
  (floor.material as THREE.MeshStandardMaterial).map!.repeat.set(10, 10);
  scene.add(floor);
  const sun = sunLight(0x8fa8ff, 0.45, moonDir, new THREE.Vector3(0, 0, 0), 12);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0x2a3a6a, 0x1a120a, 0.55));
  // Arcades on three sides.
  const wallMat = std(0xffffff, { map: plasterTexture("#e7d3b1", 41), side: THREE.DoubleSide });
  const arcade = (len: number) => {
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0);
    s.lineTo(len / 2, 0);
    s.lineTo(len / 2, 5);
    s.lineTo(-len / 2, 5);
    s.closePath();
    const n = Math.floor(len / 2.6);
    for (let i = 0; i < n; i++) {
      const pts = archShape(1.8, 3.2, true).getPoints(14).map((p) => new THREE.Vector2(p.x - len / 2 + (i + 0.5) * (len / n), p.y));
      s.holes.push(new THREE.Path(pts));
    }
    return shadowed(new THREE.Mesh(new THREE.ShapeGeometry(s, 14), wallMat));
  };
  const back = arcade(18);
  back.position.set(0, 0, -8);
  scene.add(back);
  const l = arcade(18);
  l.rotation.y = Math.PI / 2;
  l.position.set(-9, 0, 0);
  scene.add(l);
  const r = arcade(18);
  r.rotation.y = -Math.PI / 2;
  r.position.set(9, 0, 0);
  scene.add(r);
  const darkBack = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), std(0x1a120c));
  darkBack.position.set(0, 3, -10);
  scene.add(darkBack);
  // Fountain.
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.5, 8), std(0xd8c4a0));
  basin.position.set(0, 0.25, -3.4);
  scene.add(shadowed(basin));
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.15, 8), std(0x1f4a6a, { roughness: 0.05, metalness: 0.3, emissive: 0x0a1a2a }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.48, -3.4);
  scene.add(water);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.9, 8), std(0xd8c4a0));
  jet.position.set(0, 0.9, -3.4);
  scene.add(shadowed(jet));
  // Strings of lanterns.
  const lanternGlass: THREE.MeshStandardMaterial[] = [];
  const strings: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-9, 4.6, -8), new THREE.Vector3(9, 4.6, 6)],
    [new THREE.Vector3(9, 4.6, -8), new THREE.Vector3(-9, 4.6, 6)],
    [new THREE.Vector3(-9, 4.4, -2), new THREE.Vector3(9, 4.4, -2)],
    [new THREE.Vector3(-9, 4.3, 3), new THREE.Vector3(9, 4.3, 3)],
  ];
  const cableMat = std(0x1a120a);
  for (const [a, b] of strings) {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 1.0;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 4), cableMat));
    for (let i = 1; i < 14; i++) {
      const p = curve.getPoint(i / 14);
      const lt = lantern(0.8);
      lt.group.position.copy(p).add(new THREE.Vector3(0, -0.22, 0));
      lt.glass.emissiveIntensity = 0;
      lanternGlass.push(lt.glass);
      scene.add(lt.group);
    }
  }
  const lights: THREE.PointLight[] = [];
  for (const [x, z] of [[-4, -1], [4, -1], [0, 2.5], [-3, 3.5], [3.5, 3.2], [0, -4.8]]) {
    const pl = new THREE.PointLight(0xffa850, 0, 13, 1.4);
    pl.position.set(x, 3.3, z);
    scene.add(pl);
    lights.push(pl);
  }
  const embers = new Motes(500, new THREE.Vector3(0, 3, 0), new THREE.Vector3(16, 6, 12), 0xffc070, 0.25, 4);
  scene.add(embers.points);
  return {
    scene,
    sun,
    sky,
    lanternGlass,
    lights,
    embers,
    update(t, camera) {
      sky.position.copy(camera.position);
      moon.position.copy(camera.position).addScaledVector(moonDir.clone().normalize(), 300);
      moon.lookAt(camera.position);
    },
  };
}

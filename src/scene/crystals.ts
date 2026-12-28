import * as THREE from "three";
import { mulberry32 } from "./noise";
import { terrainHeight } from "./world";

export const CRYSTAL_CENTER = new THREE.Vector3(0.5, 0, -0.8);

/**
 * Emissive crystal cluster on the island. Its emission is patterned by a
 * procedural pulse that travels up each crystal, and its intensity rises in
 * the finale so the bloom pass picks it up.
 */
export class CrystalCluster {
  readonly group = new THREE.Group();
  readonly light: THREE.PointLight;
  private mat: THREE.MeshStandardMaterial;
  private uniforms = { pulseTime: { value: 0 }, glow: { value: 0 } };
  private halo: THREE.Mesh;

  constructor() {
    const rnd = mulberry32(99);
    const baseY = terrainHeight(CRYSTAL_CENTER.x, CRYSTAL_CENTER.z);
    CRYSTAL_CENTER.y = baseY;
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.scale(0.34, 1.7, 0.34);
    geo.translate(0, 1.1, 0);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0x1d3a44,
      emissive: 0x29f0ff,
      emissiveIntensity: 1,
      roughness: 0.12,
      metalness: 0.25,
      flatShading: true,
    });
    const u = this.uniforms;
    this.mat.onBeforeCompile = (shader) => {
      shader.uniforms.pulseTime = u.pulseTime;
      shader.uniforms.glow = u.glow;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vCrystalWorld;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvCrystalWorld = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float pulseTime;\nuniform float glow;\nvarying vec3 vCrystalWorld;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          {
            float band = 0.5 + 0.5 * sin( vCrystalWorld.y * 3.2 - pulseTime * 2.4 + sin( vCrystalWorld.x * 5.0 ) );
            float veins = pow( abs( sin( vCrystalWorld.x * 9.0 + vCrystalWorld.z * 7.0 + vCrystalWorld.y * 2.0 ) ), 12.0 );
            totalEmissiveRadiance *= glow * ( 0.25 + 0.7 * band + 1.2 * veins );
          }`,
        );
    };
    const count = 19;
    const mesh = new THREE.InstancedMesh(geo, this.mat, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.5 + rnd() * 2.2;
      const x = CRYSTAL_CENTER.x + Math.cos(a) * r;
      const z = CRYSTAL_CENTER.z + Math.sin(a) * r;
      const y = terrainHeight(x, z) - 0.3;
      const tilt = new THREE.Euler((rnd() - 0.5) * 0.9 * Math.min(1, r), rnd() * Math.PI, (rnd() - 0.5) * 0.9 * Math.min(1, r));
      const sc = i === 0 ? 1.9 : 0.5 + rnd() * 0.9;
      m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(tilt), new THREE.Vector3(sc, sc, sc));
      mesh.setMatrixAt(i, m);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // A thin emissive halo ring that fades in with the finale.
    this.halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.045, 8, 160),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.2).multiplyScalar(6), transparent: true, opacity: 0, depthWrite: false }),
    );
    this.halo.rotation.x = Math.PI / 2;
    this.halo.position.set(CRYSTAL_CENTER.x, baseY + 3.1, CRYSTAL_CENTER.z);
    this.group.add(this.halo);

    this.light = new THREE.PointLight(0x3ff3ff, 0, 34, 1.6);
    this.light.position.set(CRYSTAL_CENTER.x, baseY + 2.6, CRYSTAL_CENTER.z);
    this.group.add(this.light);
    this.group.name = "crystals";
  }

  update(time: number, glow: number): void {
    this.uniforms.pulseTime.value = time;
    this.uniforms.glow.value = glow;
    this.light.intensity = 1.5 + glow * 14;
    const haloMat = this.halo.material as THREE.MeshBasicMaterial;
    const ring = Math.max(0, glow - 1.3) / 1.3;
    haloMat.opacity = Math.min(1, ring);
    this.halo.scale.setScalar(0.85 + 0.15 * Math.min(1, ring));
    this.halo.rotation.z = time * 0.35;
    this.halo.position.y = CRYSTAL_CENTER.y + 3.1 + Math.sin(time * 1.3) * 0.12;
  }
}

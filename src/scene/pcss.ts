import * as THREE from "three";

/**
 * Percentage-closer soft shadows. Patches the BasicShadowMap path of three's
 * shadow chunk (which samples raw depth) with a blocker search followed by a
 * PCF filter whose radius grows with the receiver-to-blocker distance, so
 * contact shadows stay crisp and canopy shadows blur out.
 */
const PCSS_GLSL = /* glsl */ `
	#define PCSS_BLOCKER_SAMPLES 16
	#define PCSS_FILTER_SAMPLES 24
	#define PCSS_SEARCH_UV 0.010
	#define PCSS_PENUMBRA_SCALE 0.16
	#define PCSS_MIN_UV 0.00035
	#define PCSS_MAX_UV 0.012

	float pcssIgn( vec2 p ) {
		return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
	}

	vec2 pcssVogel( int i, int count, float phi ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( count ) );
		float theta = float( i ) * 2.399963229728653 + phi;
		return vec2( cos( theta ), sin( theta ) ) * r;
	}

	float pcssShadow( sampler2D shadowMap, vec3 coord ) {
		float phi = pcssIgn( gl_FragCoord.xy ) * PI2;
		float blockerSum = 0.0;
		float blockers = 0.0;
		for ( int i = 0; i < PCSS_BLOCKER_SAMPLES; i ++ ) {
			float d = textureLod( shadowMap, coord.xy + pcssVogel( i, PCSS_BLOCKER_SAMPLES, phi ) * PCSS_SEARCH_UV, 0.0 ).r;
			if ( d < coord.z ) {
				blockerSum += d;
				blockers += 1.0;
			}
		}
		if ( blockers < 0.5 ) return 1.0;
		float blocker = blockerSum / blockers;
		float penumbra = clamp( ( coord.z - blocker ) * PCSS_PENUMBRA_SCALE, PCSS_MIN_UV, PCSS_MAX_UV );
		float lit = 0.0;
		for ( int i = 0; i < PCSS_FILTER_SAMPLES; i ++ ) {
			float d = textureLod( shadowMap, coord.xy + pcssVogel( i, PCSS_FILTER_SAMPLES, phi + 1.7 ) * penumbra, 0.0 ).r;
			lit += step( coord.z, d );
		}
		return lit / float( PCSS_FILTER_SAMPLES );
	}
`;

let patched = false;

export function installPCSS(): void {
  if (patched) return;
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  // The single raw-depth lookup in the 2D basic sampler (comments are stripped
  // in three's build, so match code, not comments).
  const sample = /float depth = textureLod\( shadowMap, shadowCoord\.xy, 0\.0 \)\.r;[\s\S]*?#endif/;
  const open = "#ifdef USE_SHADOWMAP";
  const matches = chunk.match(new RegExp(sample.source, "g")) ?? [];
  if (matches.length !== 1 || !chunk.includes(open)) throw new Error("PCSS: unexpected shadow chunk layout");
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk
    .replace(sample, "shadow = pcssShadow( shadowMap, shadowCoord.xyz );")
    .replace(open, open + "\n" + PCSS_GLSL);
  patched = true;
}

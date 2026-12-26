import * as THREE from 'three';

/** Metres from the near to the far side of the sun's shadow camera, for telling how far off what casts a shadow is */
const DEEP = 299;
/** Metres across the ground that one shadow map covers */
const ACROSS = 84;

/**
 * Shadows with the sun's own softness: sharp at the foot of a post, wide at the tip of its shadow. Looks round about, in the shadow map,
 * for what is well in front of this place, first one, then four, then twelve metres, and blurs by as much. Replaces three's own filter, for the sun alone. A light whose shadow radius is 0 keeps the plain, cheap one
 */
export function softenShadows(): void {
  const from = 'shadow = (\n', chunk = THREE.ShaderChunk.shadowmap_pars_fragment, i = chunk.indexOf(from), end = ') * 0.2;', j = chunk.indexOf(end, i);
  if (i < 0 || j < 0) return;
  const look = (n: number, of: number, metres: number, wide: number) => `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${n}, ${of}, phi ) * ${(wide / ACROSS).toFixed(6)}, shadowCoord.z - ${(metres / DEEP).toFixed(6)} ) )`;
  const seen = (of: number, metres: number, wide: number) => `( 1.0 - ( ${Array.from({ length: of }, (_, n) => look(n, of, metres, wide)).join(' + ')} ) / ${of}.0 )`;
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, i)}
				if ( shadowRadius > 0.5 ) {
				float tall = ${seen(8, 0.9, 0.05)} * 0.022 + ${seen(4, 4, 0.12)} * 0.06 + ${seen(4, 12, 0.26)} * 0.13;
				radius = max( radius, tall / ${ACROSS}.0 );
				shadow = 0.0;
				for ( int k = 0; k < 9; k ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 9, phi ) * radius, shadowCoord.z - radius * 0.02 ) );
				shadow /= 9.0;
				} else if ( shadowIntensity > 0.0 ) {
				shadow = 0.0;
				for ( int k = 0; k < 4; k ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 4, phi ) * texelSize.x, shadowCoord.z ) ) * 0.25;
				}
${chunk.slice(j + end.length)}`;
}

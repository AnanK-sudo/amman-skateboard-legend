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

/**
 * Two shadow maps for the one sun: the first follows the rider and is sharp, the second holds the whole town and is drawn only when the light changes (CityShadow).
 * The second hangs on the fill light, which casts no shadow of its own, as three hands out shadow maps by light. Near the edge of the first they run into each other.
 */
export function shadeTheTown(): void {
  const C = THREE.ShaderChunk;
  if (C.shadowmap_pars_fragment.includes('townShadow')) return;
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 1
float townShadow() {
  vec2 off = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 );
  float away = directionalLightShadows[ 0 ].shadowIntensity < 0.5 ? 1.0 : smoothstep( 0.43, 0.495, max( off.x, off.y ) ), near = 1.0, far = 1.0;
  if ( away < 1.0 ) near = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
  vec3 at = vDirectionalShadowCoord[ 1 ].xyz;
  if ( away > 0.0 && at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 && at.z < 1.0 ) {
    float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2; vec2 wide = 1.3 / directionalLightShadows[ 1 ].shadowMapSize;
    at.z += directionalLightShadows[ 1 ].shadowBias;
    far = ( texture( directionalShadowMap[ 1 ], vec3( at.xy + vogelDiskSample( 0, 4, phi ) * wide, at.z ) ) + texture( directionalShadowMap[ 1 ], vec3( at.xy + vogelDiskSample( 1, 4, phi ) * wide, at.z ) )
      + texture( directionalShadowMap[ 1 ], vec3( at.xy + vogelDiskSample( 2, 4, phi ) * wide, at.z ) ) + texture( directionalShadowMap[ 1 ], vec3( at.xy + vogelDiskSample( 3, 4, phi ) * wide, at.z ) ) ) * 0.25;
  }
  return mix( near, far, away );
}
#endif
`;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS \)/, `#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 1
		#if UNROLLED_LOOP_INDEX == 0
		directLight.color *= receiveShadow ? townShadow() : 1.0;
		#endif
		#elif defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )`);
}

import * as THREE from 'three';

/** As bright as a pixel may get: just under the most that the picture can hold */
const BRIGHTEST = '6.0e4';

/**
 * One pixel that is no number turns the whole picture black for a frame, as the glow round bright things spreads it to every other pixel.
 * Some models have corners that face nowhere, and working out which way those face divides nothing by nothing. Goes into every material of three's own, before any is made
 */
export function keepPictureSound(): void {
  const chunks = THREE.ShaderChunk;
  chunks.normal_vertex = chunks.normal_vertex.replace('vNormal = normalize( transformedNormal );',
    'vNormal = dot( transformedNormal, transformedNormal ) > 1e-12 ? normalize( transformedNormal ) : vec3( 0.0, 0.0, 1.0 );');
  // Whatever else may go wrong. By its bits, as a graphics card may take it that a number is always a number
  chunks.opaque_fragment += `
{ uvec4 bits = floatBitsToUint( gl_FragColor ) & 0x7f800000u;
  if ( any( equal( bits, uvec4( 0x7f800000u ) ) ) ) gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
  gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( ${BRIGHTEST} ) ); }
`;
}

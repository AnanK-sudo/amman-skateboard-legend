export interface SourceRule {
  pack: string;
  include: RegExp;
  exclude?: RegExp;
  nameFrom?: 'file' | 'folder';
  split?: RegExp;
}

export interface KitConfig {
  kit: string;
  sources: SourceRule[];
  scale?: number;
  maxTex: number;
  people?: boolean;
}

const CM = 0.01;

export const KITS: KitConfig[] = [
  { kit: 'facades', maxTex: 512, sources: [{ pack: 'buildings', include: /^obj\/.*\.obj$/i, exclude: /LowPoly/i }] },
  {
    kit: 'cityprops', maxTex: 512, scale: CM, sources: [
      { pack: 'cityenv1', include: /\.(fbx|obj)$/i, nameFrom: 'folder' },
      { pack: 'cityenv2', include: /\.fbx$/i, nameFrom: 'folder' },
    ],
  },
  {
    kit: 'industrial', maxTex: 512, scale: CM, sources: [
      { pack: 'industrial1', include: /\.fbx$/i, nameFrom: 'folder' },
      { pack: 'industrial2', include: /\.fbx$/i, nameFrom: 'folder' },
    ],
  },
  {
    kit: 'pickups', maxTex: 256, scale: CM, sources: [
      { pack: 'food', include: /\.fbx$/i, nameFrom: 'folder' },
      { pack: 'gadgets', include: /\.fbx$/i, nameFrom: 'folder' },
    ],
  },
  { kit: 'plants', maxTex: 256, sources: [{ pack: 'plants', include: /\.glb$/i }] },
  { kit: 'urban-roads', maxTex: 256, sources: [{ pack: 'urban', include: /^URBAN\/Roads\/.*\.glb$/i }] },
  {
    kit: 'urban-street', maxTex: 256, sources: [
      { pack: 'urban', include: /^URBAN\/(Traffic lights|Bus stops|Litter|Cones & Barriers|Pipes|Vents)\/.*\.glb$/i },
    ],
  },
  { kit: 'urban-walls', maxTex: 256, sources: [{ pack: 'urban', include: /^URBAN\/Walls & Fences\/.*\.glb$/i }] },
  { kit: 'urban-buildings', maxTex: 256, sources: [{ pack: 'urban', include: /^URBAN\/(Building Parts|Buildings Prebuild)\/.*\.glb$/i }] },
  { kit: 'cars', maxTex: 512, sources: [{ pack: 'cars', include: /Models\/Car_0\d\.glb$/i }] },
  { kit: 'elbo-buildings', maxTex: 512, sources: [{ pack: 'elbo-buildings', include: /Models\/Buildings\.glb$/i, split: /.*/ }] },
  {
    kit: 'trees', maxTex: 512, sources: [{
      pack: 'vegetation', include: /Models\/Vegetation\.fbx$/i,
      split: /^(Tree(_\d\d)?(_[VN])?|Tree_B|Rock_\d\d(_[VN])?|Grass_P0\d\d|Trunk(_\d\d)?(_[VNP])?)$/,
    }],
  },
  { kit: 'hedges', maxTex: 256, sources: [{ pack: 'hedges', include: /bushes_(summer|dead)\/.*\.glb$/i }] },
  // Characters PSX 1.2 ships Character_Monster to _05 without skeletons; the rigged copies in the older
  // Characters_psx.rar (Models/Killers) replace them in assets-src before building
  {
    kit: 'people', maxTex: 512, people: true, sources: [{
      pack: 'characters', include: /\/Rig\/(Male|Female|Killer_M)\/.*\.fbx$/i,
      exclude: /_HM|Exotic/i,
    }],
  },
];

export const TILING: Array<{ name: string; pack: string; file: string }> = [
  { name: 'concrete_bare', pack: 'fences', file: 'textures/concrete_bare.jpg' },
  { name: 'sidewalk', pack: 'fences', file: 'textures/sidewalk.jpg' },
  { name: 'road1', pack: 'fences', file: 'textures/road1_alt.png' },
  { name: 'road2', pack: 'fences', file: 'textures/road2.png' },
  { name: 'brick_wall', pack: 'fences', file: 'textures/brick_wall.jpg' },
  { name: 'stonewall', pack: 'fences', file: 'textures/stonewall.jpg' },
  { name: 'stucco', pack: 'fences', file: 'textures/sctucco.jpg' },
  { name: 'placard', pack: 'fences', file: 'textures/plackard_wall.jpg' },
  { name: 'rooftiles', pack: 'fences', file: 'textures/rooftiles.jpg' },
  { name: 'wood_wall', pack: 'fences', file: 'textures/low_wooden_wall.jpg' },
  { name: 'bricks', pack: 'buildings', file: 'textures/seamless-tilable-bricks.jpg' },
  { name: 'metal', pack: 'buildings', file: 'textures/Metal_seamless2_ch16.jpg' },
  { name: 'asphalt', pack: 'buildings', file: 'textures/background-1411379004Euy.jpg' },
];

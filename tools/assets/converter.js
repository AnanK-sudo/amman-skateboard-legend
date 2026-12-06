import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const IMG = /\.(png|jpe?g|tga|bmp)$/i;

function makeManager(texIndex, missing) {
  let pending = 0;
  const mgr = new THREE.LoadingManager();
  const start = mgr.itemStart.bind(mgr), end = mgr.itemEnd.bind(mgr), fail = mgr.itemError.bind(mgr);
  mgr.itemStart = (u) => { pending++; start(u); };
  mgr.itemEnd = (u) => { pending--; end(u); };
  mgr.itemError = (u) => { missing.add(decodeURIComponent(u).split(/[\\/]/).pop()); fail(u); };
  mgr.setURLModifier((u) => {
    const d = decodeURIComponent(u);
    if (!IMG.test(d) || d.startsWith('data:') || d.startsWith('blob:')) return u;
    const hit = texIndex[d.split(/[\\/]/).pop().toLowerCase()];
    return hit ?? u;
  });
  mgr.idle = async () => { while (pending > 0) await new Promise((r) => setTimeout(r, 50)); };
  return mgr;
}

async function loadSource(item, mgr) {
  if (item.ext === 'glb' || item.ext === 'gltf') return (await new GLTFLoader(mgr).loadAsync(item.url)).scene;
  if (item.ext === 'fbx') return await new FBXLoader(mgr).loadAsync(item.url);
  const ol = new OBJLoader(mgr);
  if (item.mtl) {
    const mtl = await new MTLLoader(mgr).loadAsync(item.mtl).catch(() => null);
    if (mtl) { mtl.preload(); ol.setMaterials(mtl); }
  }
  return await ol.loadAsync(item.url);
}

const texLoader = new THREE.TextureLoader();
const pickSibling = (sibs, re) => sibs.find((s) => re.test(decodeURIComponent(s).split('/').pop()));

const validTex = (t) => !!t && !!t.image && ((t.image.width ?? 0) > 0 || !!t.image.data);

function plainMaterial(src, fallbackMap) {
  const map = validTex(src.map) ? src.map : validTex(fallbackMap) ? fallbackMap : null;
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const hasAlphaMap = !!src.alphaMap || (src.transparent && !!map);
  return new THREE.MeshStandardMaterial({
    name: src.name,
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map,
    transparent: !!src.transparent && !map,
    alphaTest: src.alphaTest || (hasAlphaMap ? 0.5 : 0),
    opacity: src.opacity ?? 1,
    side: src.side ?? THREE.FrontSide,
    vertexColors: !!src.vertexColors,
    metalness: 0,
    roughness: 1,
  });
}

async function normalizeMaterials(obj, item, mgr) {
  const base = item.siblings && pickSibling(item.siblings, /(base_?colou?r|albedo|diffuse)/i);
  const fallback = base ? await new Promise((res) => texLoader.load(base, res, undefined, () => res(null))) : null;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material).map((m) => plainMaterial(m, fallback));
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  await mgr.idle();
}

const sanitize = (s) => s.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || 'node';

function unwrapSingle(root) {
  let node = root;
  while (node.children.length === 1 && node.children[0].children.length > 1) node = node.children[0];
  return node;
}

function wrapAsset(object, name, scale) {
  const inner = new THREE.Group();
  inner.add(object);
  inner.scale.setScalar(scale);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const outer = new THREE.Group();
  outer.name = name;
  outer.add(inner);
  return outer;
}

async function exportGlb(scene, maxTex) {
  const ab = await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: maxTex, onlyVisible: true, animations: [] });
  let s = '';
  const bytes = new Uint8Array(ab);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function assetsFor(item, spec, mgr) {
  const root = await loadSource(item, mgr);
  await mgr.idle();
  await normalizeMaterials(root, item, mgr);
  if (!item.split) return [{ name: item.name, object: root }];
  const holder = new THREE.Scene();
  holder.add(root);
  holder.updateMatrixWorld(true);
  const parent = unwrapSingle(root);
  const re = new RegExp(item.split, 'i');
  const picked = [...parent.children].filter((c) => re.test(c.name));
  return picked.map((child) => {
    const g = new THREE.Group();
    holder.add(g);
    g.attach(child);
    return { name: child.name, object: g };
  });
}

window.listNodes = async (spec) => {
  const missing = new Set();
  const mgr = makeManager(spec.texIndex, missing);
  const out = [];
  for (const item of spec.items) {
    const root = await loadSource(item, mgr);
    out.push(...unwrapSingle(root).children.map((c) => c.name));
  }
  return out;
};

window.convertKit = async (spec) => {
  const missing = new Set();
  const mgr = makeManager(spec.texIndex, missing);
  const names = new Set();
  const log = [];
  const kitScene = new THREE.Scene();
  for (const item of spec.items) {
    for (const { name, object } of await assetsFor(item, spec, mgr)) {
      let id = sanitize(name);
      if (names.has(id)) { id = sanitize(item.folder + '_' + name); log.push(`renamed ${name} -> ${id}`); }
      if (names.has(id)) throw new Error(`node name collision: ${id} in ${spec.kit}`);
      names.add(id);
      const wrapped = wrapAsset(object, id, spec.scale ?? 1);
      if (spec.people) {
        const s = new THREE.Scene();
        s.add(wrapped);
        await window.saveFile(`${id}.glb`, await exportGlb(s, spec.maxTex));
      } else {
        kitScene.add(wrapped);
      }
    }
  }
  if (!spec.people) await window.saveFile(`${spec.kit}.glb`, await exportGlb(kitScene, spec.maxTex));
  return { count: names.size, missing: [...missing], log };
};

window.__ready = true;

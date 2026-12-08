// The orca's looks. Every skin shares the same swimming and jaw code from shaders.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as G from './shaders.js';

// jaw numbers were measured on each model; change them if you swap a model
const MODELS = {
  realistic: {
    url: '../../assets/orca-realistic.glb',
    jawLine: [0.375, -0.052, 0.495, -0.068], jawShape: [-0.125, 0.50, 0.014]
  },
  skeleton: {
    url: '../../assets/orca-skeleton.glb',
    jawLine: [0.305, -0.028, 0.495, -0.062], jawShape: [-0.150, 0.52, 0]
  }
};

export const SKINS = {
  realistic: { model: 'realistic', build: solid },
  skeleton: { model: 'skeleton', build: solid },
  hologram: { model: 'realistic', build: hologram },
  particles: { model: 'realistic', build: particles },
  wireframe: { model: 'realistic', build: wireframe },
  ascii: { model: 'realistic', build: ascii }
};

const PARTICLES = 7000;
const TRAIL = 220;

const loader = new GLTFLoader();
const cache = new Map();

function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, loader.loadAsync(MODELS[name].url).then((gltf) => {
      let mesh = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      const map = mesh.material.map;
      map.colorSpace = THREE.SRGBColorSpace;
      mesh.geometry.computeBoundingBox();
      return { geometry: mesh.geometry, map };
    }).catch((e) => { cache.delete(name); throw e; }));
  }
  return cache.get(name);
}

function shader(uniforms, vertexShader, fragmentShader, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, ...extra });
}

// ---------------------------------------------------------------- lit, textured body
function solid({ geometry, map }, uniforms) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0, envMapIntensity: 0.12 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + G.DEFORM)
      .replace('#include <begin_vertex>', 'vec3 transformed = deform(vec3(position));');
    // the cyan tech seams in the texture glow softly and breathe
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float seam = smoothstep(0.03, 0.10, min(diffuseColor.g, diffuseColor.b) - diffuseColor.r)
                   * (1.0 - smoothstep(0.10, 0.20, diffuseColor.r));
        totalEmissiveRadiance += vec3(0.05, 0.75, 0.9) * seam * (1.1 + 0.5 * sin(uTime * 1.4));`);
  };
  return { object: new THREE.Mesh(geometry, material), owned: [material] };
}

function hologram({ geometry, map }, uniforms) {
  const material = shader({ ...uniforms, uMap: { value: map } }, G.HOLO_VERT, G.HOLO_FRAG);
  return { object: new THREE.Mesh(geometry, material), owned: [material] };
}

// ---------------------------------------------------------------- ASCII art
const RAMP = '.:-=+*01#@';          // faintest to densest

function glyphAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 16 * RAMP.length;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 25px Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...RAMP].forEach((ch, i) => ctx.fillText(ch, 16 * i + 8, 12));
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function ascii({ geometry, map }, uniforms) {
  const glyphs = glyphAtlas();
  const cell = new THREE.Vector2();
  const material = shader({ ...uniforms, uMap: { value: map }, uGlyphs: { value: glyphs },
    uCount: { value: RAMP.length }, uCell: { value: cell } }, G.HOLO_VERT, G.ASCII_FRAG);
  const object = new THREE.Mesh(geometry, material);
  // characters stay the same size on screen whatever the performance setting
  object.onBeforeRender = (renderer) => cell.set(8, 12).multiplyScalar(renderer.getPixelRatio());
  return { object, owned: [material, glyphs] };
}

// ---------------------------------------------------------------- wireframe
// Merge vertices that share a grid cell: the full mesh is so dense its lines would be solid.
function simplify(geometry, grid) {
  const pos = geometry.attributes.position;
  const index = geometry.index.array;
  const box = geometry.boundingBox;
  const cell = (box.max.z - box.min.z) / grid;
  const cells = new Map();
  const remap = new Uint32Array(pos.count);
  const sums = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    let c = cells.get(key);
    if (c === undefined) { c = sums.length; cells.set(key, c); sums.push([0, 0, 0, 0]); }
    const s = sums[c];
    s[0] += x; s[1] += y; s[2] += z; s[3] += 1;
    remap[i] = c;
  }
  const points = new Float32Array(sums.length * 3);
  sums.forEach((s, i) => points.set([s[0] / s[3], s[1] / s[3], s[2] / s[3]], i * 3));
  const tris = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = remap[index[i]], b = remap[index[i + 1]], c = remap[index[i + 2]];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(points, 3));
  out.setIndex(tris);
  return out;
}

function wireframe({ geometry }, uniforms) {
  const low = simplify(geometry, 26);
  const edges = new THREE.WireframeGeometry(low);
  const lineMat = shader({ ...uniforms }, G.LINE_VERT, G.LINE_FRAG);
  const bodyMat = shader({ ...uniforms }, G.LINE_VERT,
    'void main() { gl_FragColor = vec4(0.01, 0.06, 0.12, 0.42); }',
    { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(low, bodyMat), new THREE.LineSegments(edges, lineMat));
  return { object: group, owned: [low, edges, lineMat, bodyMat] };
}

// ---------------------------------------------------------------- particle hologram + trail
// Scatter points evenly over the surface, coloured from the markings under each one.
function particles({ geometry, map }, uniforms, scene) {
  const pos = geometry.attributes.position, uv = geometry.attributes.uv, index = geometry.index.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const areas = new Float32Array(index.length / 3);
  let total = 0;
  for (let t = 0; t < areas.length; t++) {
    a.fromBufferAttribute(pos, index[t * 3]);
    b.fromBufferAttribute(pos, index[t * 3 + 1]);
    c.fromBufferAttribute(pos, index[t * 3 + 2]);
    total += n.subVectors(b, a).cross(c.clone().sub(a)).length();
    areas[t] = total;
  }

  const image = map.image;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, 512, 512);
  const pixels = ctx.getImageData(0, 0, 512, 512).data;

  const points = new Float32Array(PARTICLES * 3), tones = new Float32Array(PARTICLES * 3);
  const seeds = new Float32Array(PARTICLES);
  for (let i = 0; i < PARTICLES; i++) {
    const target = Math.random() * total;
    let lo = 0, hi = areas.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (areas[mid] < target) lo = mid + 1; else hi = mid; }
    let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const ia = index[lo * 3], ib = index[lo * 3 + 1], ic = index[lo * 3 + 2];
    points[i * 3] = pos.getX(ia) * w + pos.getX(ib) * u + pos.getX(ic) * v;
    points[i * 3 + 1] = pos.getY(ia) * w + pos.getY(ib) * u + pos.getY(ic) * v;
    points[i * 3 + 2] = pos.getZ(ia) * w + pos.getZ(ib) * u + pos.getZ(ic) * v;
    const tx = Math.min(511, Math.floor((uv.getX(ia) * w + uv.getX(ib) * u + uv.getX(ic) * v) * 512));
    const ty = Math.min(511, Math.floor((uv.getY(ia) * w + uv.getY(ib) * u + uv.getY(ic) * v) * 512));
    const o = (Math.max(0, ty) * 512 + Math.max(0, tx)) * 4;
    const bright = (pixels[o] + pixels[o + 1] + pixels[o + 2]) / 765;
    // white markings stay white, black skin becomes deep blue-cyan so it shows on any desktop
    tones.set(bright > 0.45 ? [0.92, 1.0, 1.0] : [0.05, 0.45 + Math.random() * 0.3, 0.85], i * 3);
    seeds[i] = Math.random();
  }

  const cloud = new THREE.BufferGeometry();
  cloud.setAttribute('position', new THREE.BufferAttribute(points, 3));
  cloud.setAttribute('tone', new THREE.BufferAttribute(tones, 3));
  cloud.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const dotMat = shader({ ...uniforms, uSize: { value: 3.4 } },
    G.DOT_VERT, G.DOT_FRAG, { depthWrite: false });
  const object = new THREE.Points(cloud, dotMat);
  object.frustumCulled = false;
  object.onBeforeRender = (renderer) => { dotMat.uniforms.uSize.value = 3.4 * renderer.getPixelRatio(); };

  // the trail is a fixed pool of points that get recycled, so it never grows in memory
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3);
  const born = new THREE.BufferAttribute(new Float32Array(TRAIL).fill(-100), 1);
  trailGeo.setAttribute('position', trailPos);
  trailGeo.setAttribute('born', born);
  const trailMat = shader({ uTime: uniforms.uTime, uSize: { value: 4.5 } },
    G.TRAIL_VERT, G.TRAIL_FRAG, { depthWrite: false });
  const trail = new THREE.Points(trailGeo, trailMat);
  trail.frustumCulled = false;
  trail.onBeforeRender = (renderer) => { trailMat.uniforms.uSize.value = 4.5 * renderer.getPixelRatio(); };
  scene.add(trail);

  let next = 0, last = 0;
  const tail = new THREE.Vector3();
  const update = (time, speed) => {
    if (speed < 8 || time - last < 0.03) return;     // no trail while she rests
    last = time;
    const s = uniforms.uZMin.value;
    tail.set((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.06, s + 0.04);
    object.localToWorld(tail);
    trailPos.setXYZ(next, tail.x, tail.y, tail.z);
    born.setX(next, time);
    next = (next + 1) % TRAIL;
    trailPos.needsUpdate = true;
    born.needsUpdate = true;
  };
  return { object, update, extra: trail, owned: [cloud, dotMat, trailGeo, trailMat] };
}

// ---------------------------------------------------------------- the switcher
/**
 * Holds whichever skin is showing. `group` goes into the pet's pivot.
 * `hitMesh` is the plain body, used for clicking even when it is not drawn.
 */
export function createSkins(scene, uniforms, onModel) {
  const group = new THREE.Group();
  const hitMaterial = new THREE.MeshBasicMaterial();
  let current = null, hitMesh = null, request = 0, sparse = false;

  function clear() {
    if (!current) return;
    group.remove(current.object);
    if (current.extra) scene.remove(current.extra);
    current.owned.forEach((x) => x.dispose());      // models and textures stay cached
    current = null;
  }

  async function set(name) {
    const skin = SKINS[name] || SKINS.realistic;
    const mine = ++request;
    const model = await loadModel(skin.model);
    if (mine !== request) return;                   // a newer choice arrived meanwhile
    clear();

    const info = MODELS[skin.model];
    const box = model.geometry.boundingBox;
    uniforms.uZMin.value = box.min.z;
    uniforms.uZMax.value = box.max.z;
    uniforms.uAmp.value = (box.max.z - box.min.z) * 0.055;     // ~5.5% of body length
    uniforms.uJawLine.value.fromArray(info.jawLine);
    uniforms.uJawShape.value.fromArray(info.jawShape);

    if (hitMesh) group.remove(hitMesh);
    hitMesh = new THREE.Mesh(model.geometry, hitMaterial);
    hitMesh.visible = false;                        // raycasts still hit an invisible mesh
    group.add(hitMesh);

    current = skin.build(model, uniforms, scene);
    group.add(current.object);
    sparse = skin.model === 'skeleton';
    onModel(box);
  }

  return {
    group,
    set,
    hitMesh: () => hitMesh,
    sparse: () => sparse,
    update: (time, speed) => { if (current && current.update) current.update(time, speed); }
  };
}

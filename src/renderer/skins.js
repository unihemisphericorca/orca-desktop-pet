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
  ascii: { model: 'realistic', build: ascii }
};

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

// ---------------------------------------------------------------- the switcher
/**
 * Holds whichever skin is showing. `group` goes into the pet's pivot.
 * `hitMesh` is the plain body, used for clicking even when it is not drawn.
 */
export function createSkins(uniforms, onModel) {
  const group = new THREE.Group();
  const hitMaterial = new THREE.MeshBasicMaterial();
  let current = null, hitMesh = null, request = 0, sparse = false;

  function clear() {
    if (!current) return;
    group.remove(current.object);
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

    current = skin.build(model, uniforms);
    group.add(current.object);
    sparse = skin.model === 'skeleton';
    onModel(box);
  }

  return {
    group,
    set,
    hitMesh: () => hitMesh,
    sparse: () => sparse
  };
}

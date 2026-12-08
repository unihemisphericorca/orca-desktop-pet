// Orca desktop pet — heading-based swimming, corner resting, drag, glass bubble.
//
// The motion model from the swimming spec: she has a HEADING and a forward speed, and she
// can only go where the nose points. Turning is rate-limited, so a 180 always becomes a
// visible arc, never a slide or a reverse. Speed drops while she turns, which is what makes
// it read as swimming rather than sliding.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createSkins } from './skins.js';
import { createFx } from './fx.js';
import { ACTIONS } from './actions.js';

const canvas = document.getElementById('c');
let W = window.innerWidth;
let H = window.innerHeight;
const MARGIN = 120;            // keeps flukes and fins off the edges

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
renderer.setPixelRatio(1);              // full-screen retina rendering costs far more than it shows
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// a long lens, so she looks the same wherever she is, including on another monitor
const camera = new THREE.PerspectiveCamera(8, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(1.6, 2.6, 8.4).multiplyScalar(3.83);
camera.lookAt(0, 0.1, 0);

const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(2.4, 5.2, 3.2); scene.add(key);
const fill = new THREE.DirectionalLight(0x9dc6e8, 0.7); fill.position.set(-3.6, 1.0, 2.2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xbfe6ff, 1.5); rim.position.set(-1.4, 2.0, -5.0); scene.add(rim);
scene.add(new THREE.HemisphereLight(0xdcefff, 0x14232c, 0.5));

const uniforms = {
  uTime: { value: 0 }, uSwim: { value: 1.0 }, uBend: { value: 0.0 },
  uZMin: { value: -0.5 }, uZMax: { value: 0.5 }, uAmp: { value: 0.055 },
  uPhase: { value: 0 }, uSwing: { value: 1 },
  uTilt: { value: 0 }, uJawOpen: { value: 0 }, uJawLine: { value: new THREE.Vector4() }, uJawShape: { value: new THREE.Vector2() }
};
const bodySize = new THREE.Vector3(0.38, 0.48, 1);

const root = new THREE.Group();
scene.add(root);


let pivot = null;
const headPoint = new THREE.Vector3();

// ---------------------------------------------------------------- model and skins
let basePx = 0;
let currentSkin = 'realistic';
function fitScale() {
  const camDist = camera.position.length();
  const visibleH = 2 * camDist * Math.tan((camera.fov * Math.PI / 180) / 2);
  const worldPerPx = (visibleH * camera.aspect) / W;
  // decided once, so she keeps her size when she moves to a different screen
  basePx = basePx || Math.max(160, Math.min(380, W * 0.185));
  const targetPx = basePx;
  pivot.scale.setScalar((targetPx * worldPerPx) / window.__bodyLen);
  return targetPx;
}

const skins = createSkins(scene, uniforms, (box) => {
  box.getSize(bodySize);
  window.__bodyLen = bodySize.z;
  if (!pivot) {
    pivot = new THREE.Group();
    pivot.add(skins.group);
    root.add(pivot);
  }
  box.getCenter(skins.group.position).negate();
  HALF_LEN = fitScale() / 2;
  layoutCorners();
  window.__orcaReady = true;
});

function setSkin(name) {
  currentSkin = name;
  return skins.set(name).catch((err) => { window.__orcaError = String(err); console.error('skin failed', String(err)); });
}
if (window.pet && window.pet.onSkin) window.pet.onSkin(setSkin);

// a "mirror" window only draws what the main window tells it to, on the other screen
const query = new URLSearchParams(location.search);
const MIRROR = query.has('mirror');
const loaded = setSkin(query.get('skin') || 'realistic');

// ---------------------------------------------------------------- motion model
const now = () => performance.now() / 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function spring(cur, target, dt, rate) {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

// heading: 0 = travelling right, π/2 = down, π = left. Speed is always forward.
const pose = {
  x: W * 0.72, y: H * 0.66,
  heading: Math.PI,
  speed: 0,
  roll: 0, pitch: 0, jaw: 0, bend: 0, yaw: Math.PI,
  depth: 0.3               // 0 = close to you, 1 = far away
};
const aim = { x: pose.x, y: pose.y };

const CRUISE = 58;       // px/s — inside the 35-85 spec band
const TURN_RATE = 1.25;  // rad/s — a 180 takes ~2.5 s

// Rest anchors sit just far enough in that her nose and flukes stay on screen, so she
// really rests in a corner and leaves the middle for your work.
let HALF_LEN = 125;            // px, half her visible length (set once the model loads)
const HALF_HGT = 95;
let CORNERS = [];
function layoutCorners() {
  const x = HALF_LEN + 24, y = HALF_HGT + 40;
  CORNERS = [
    { x: W - x, y: H - y },
    { x, y: H - y },
    { x: W - x, y },
    { x, y }
  ];
}
layoutCorners();

const S = {
  REST: 'rest', SWIM: 'swim', CIRCLE: 'circle', FACE: 'face', PATROL: 'patrol',
  DEPART: 'depart', DRAG: 'drag', SETTLE: 'settle', ROLL: 'roll',
  FIG8: 'fig8', LOOP: 'loop', ACT: 'act', CROSS: 'cross', ARRIVE: 'arrive'
};
const state = { name: S.SWIM, t: 0, until: 0, circleDir: 1, circleT: 0, anchor: null, spin: 0, nextTrick: 0 };

let act = null;          // the orca behaviour being performed, see actions.js

function enter(name) {
  if (mirroring && name !== S.CROSS && name !== S.ARRIVE) endMirror();
  if (act && act.def.end) act.def.end(act, orcaView);
  act = null;
  state.name = name;
  state.t = 0;
}

// how deep into the screen she is heading
let depthAim = 0.3;
const depthScale = (d) => 1.2 - 0.7 * d;          // 1.2x up close, half size far away

function startRoll() {
  enter(S.ROLL);
  state.until = now() + 3.0;
}

function startFig8() {
  enter(S.FIG8);
  state.trickT = 0;
  state.cx = clamp(pose.x, W * 0.35, W * 0.65);
  state.cy = clamp(pose.y, H * 0.40, H * 0.70);
  state.until = now() + 11;
}

function startLoop() {
  enter(S.LOOP);
  state.trickT = 0;
  state.cx = clamp(pose.x, W * 0.35, W * 0.65);
  state.cy = clamp(pose.y, H * 0.35, H * 0.68);
  state.until = now() + 9;
}

// the three tricks, in the order she asked for them
const TRICKS = [
  { name: 'barrel roll', run: startRoll }
];
let trickIndex = 0;

function nextTrick() {
  const t = TRICKS[trickIndex % TRICKS.length];
  trickIndex++;
  held = false;                   // a trick needs room to swim
  bubble.classList.remove('show');
  t.run();
  return t.name;
}

// what she does on her own: the quieter behaviours, so she does not distract you
const OWN_ACTIONS = ['breathe', 'breathe', 'breathe', 'echolocate', 'bubblering', 'spyhop', 'roll', 'circle', 'nap'];

function pickTrick() {
  perform(OWN_ACTIONS[Math.floor(Math.random() * OWN_ACTIONS.length)]);
}

// ---------------------------------------------------------------- orca behaviours
const fx = createFx(document.getElementById('stage'));
const orcaView = {
  pose, state, fx,
  W: () => W,
  H: () => H,
  halfLen: () => HALF_LEN,
  halfH: () => HALF_HGT,
  size: () => HALF_LEN * 2 * depthScale(pose.depth),     // her length on screen right now
  // screen position of a spot on her body, in body lengths (up, toward the nose)
  point: (up, ahead) => {
    if (!pivot) return { x: pose.x, y: pose.y };
    const v = new THREE.Vector3(0, up * bodySize.z, ahead * bodySize.z);
    pivot.localToWorld(v).project(camera);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  },
  steer: (dt, x, y, speedScale, turnScale) => steer(dt, x, y, speedScale, turnScale)
};

// everything the menu can ask for
function perform(name) {
  if (press) return;                    // not while you are holding her
  held = false;
  bubble.classList.remove('show');
  state.home = null;
  if (name === 'screen') { goCross(sides[0]); return; }
  if (name === 'hello') return hold();
  if (name === 'roll') return startRoll();
  if (name === 'circle') return goCircle();
  if (name === 'corner') return goRest();
  if (name === 'far' || name === 'close') {
    goExplore();
    depthAim = name === 'far' ? 1 : 0;
    return;
  }
  const def = ACTIONS[name];
  if (!def) return;
  enter(S.ACT);
  act = { def, dt: 0 };
  depthAim = 0.25;
  def.begin(act, orcaView);
}
if (window.pet && window.pet.onAction) window.pet.onAction(perform);

function nearestCorner() {
  let best = CORNERS[0], bd = 1e9;
  for (const c of CORNERS) {
    const d = (c.x - pose.x) ** 2 + (c.y - pose.y) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function goRest() {
  state.home = null;
  depthAim = rand(0.2, 0.75);
  const c = nearestCorner();
  aim.x = c.x; aim.y = c.y;
  enter(S.REST);
  state.until = now() + rand(20, 60);          // spec: 20-60 s, sometimes longer
}

// ---------------------------------------------------------------- other monitors
let sides = [];              // directions that have another screen
let nextCrossAt = 0;

let mirroring = false;       // a second window is drawing her on the other screen
let moved = false;           // our window has moved to that screen
let mirrorTimer = 0;

function endMirror() {
  mirroring = false;
  clearTimeout(mirrorTimer);
  if (window.pet && window.pet.mirrorEnd) window.pet.mirrorEnd();
}

// swim off that edge. The other screen shows the part of her that has crossed, and once
// she is completely over, this window moves there too.
function goCross(side) {
  if (!sides.includes(side)) return false;
  enter(S.CROSS);
  state.side = side;
  state.other = null;          // size and offset of the other screen, once it is ready
  state.asked = false;
  state.home = null;
  depthAim = 0.3;
  nextCrossAt = now() + 90;
  mirroring = true;
  moved = false;
  window.pet.crossStart(side, currentSkin);
  return true;
}

if (window.pet && window.pet.onScreens) {
  window.pet.onScreens((list) => { sides = list; });
  window.pet.onMirrorReady((other) => { if (state.name === S.CROSS) state.other = other; });
  window.pet.onArrived((shift) => {
    setTimeout(() => {                   // give the window a moment to take its new size
      resizeToViewport();
      pose.x -= shift.dx;                // same spot on the desk, new window coordinates
      pose.y -= shift.dy;
      const side = state.side;
      aim.x = side === 'right' ? W * 0.3 : side === 'left' ? W * 0.7 : pose.x;
      aim.y = side === 'down' ? H * 0.4 : side === 'up' ? H * 0.6 : clamp(pose.y, HALF_HGT, H - HALF_HGT);
      moved = true;
      enter(S.ARRIVE);
      mirrorTimer = setTimeout(endMirror, 600);     // our own picture is up by now
    }, 150);
  });
}

function goExplore() {
  state.home = null;
  // now and then she visits your other screen
  if (sides.length && now() > nextCrossAt && Math.random() < 0.15) {
    goCross(sides[Math.floor(Math.random() * sides.length)]);
    return;
  }
  depthAim = Math.random();        // sometimes off into the distance, sometimes up close
  // exploration stays near the edges, never straight through the middle
  const edge = Math.floor(rand(0, 4));
  const t = rand(0.15, 0.85);
  aim.x = edge < 2 ? rand(MARGIN, W - MARGIN) : (edge === 2 ? W - MARGIN * 0.8 : MARGIN * 0.8);
  aim.y = edge >= 2 ? rand(MARGIN, H - MARGIN) : (edge === 0 ? H - MARGIN * 0.8 : MARGIN * 0.8);
  aim.x = clamp(aim.x, MARGIN, W - MARGIN);
  aim.y = clamp(aim.y, MARGIN, H - MARGIN);
  enter(S.SWIM);
  state.until = now() + rand(5, 12);
}

function goPatrol() {
  enter(S.PATROL);
  state.patrolDir = Math.random() < 0.5 ? 1 : -1;
  state.crossings = 0;
  state.until = now() + rand(12, 20);
}

function goCircle() {
  enter(S.CIRCLE);
  state.circleT = 0;
  state.circleDir = Math.random() < 0.5 ? 1 : -1;
  state.until = now() + rand(10, 15);
}

let hasTrack = false;
function showBubble() { bubble.classList.toggle('show', hasTrack); }

function faceViewer() {
  enter(S.FACE);
  depthAim = 0.1;                 // comes closer to look at you
  showBubble();
  aim.x = W * 0.5; aim.y = H * 0.5;
}

let held = false;

function hold() {
  held = true;
  faceViewer();
  state.anchor = { x: pose.x, y: pose.y };
  aim.x = pose.x; aim.y = pose.y;
}

function release() {
  held = false;
  bubble.classList.remove('show');
  goExplore();          // free to swim anywhere again
}

function depart() {
  enter(S.DEPART);
  bubble.classList.remove('show');
  const goRight = pose.x < W * 0.5;
  aim.x = goRight ? W - MARGIN : MARGIN;
  aim.y = clamp(pose.y + rand(-80, 80), MARGIN, H - MARGIN);
}

// ---------------------------------------------------------------- steering
function steer(dt, targetX, targetY, speedScale = 1, turnScale = 1) {
  const dx = targetX - pose.x;
  const dy = targetY - pose.y;
  const dist = Math.hypot(dx, dy);
  const wanted = Math.atan2(dy, dx);
  const delta = wrapAngle(wanted - pose.heading);

  // rate-limited turn: she always arcs into a new direction instead of sliding
  const maxTurn = TURN_RATE * turnScale * dt;
  pose.heading = wrapAngle(pose.heading + clamp(delta, -maxTurn, maxTurn));

  // slow down while turning hard, accelerate when aligned
  const alignment = Math.max(0.18, Math.cos(clamp(delta, -1.2, 1.2)));
  const wantedSpeed = Math.min(CRUISE, dist * 1.6) * alignment * speedScale;
  pose.speed = spring(pose.speed, wantedSpeed, dt, 1.8);

  pose.x += Math.cos(pose.heading) * pose.speed * dt;
  pose.y += Math.sin(pose.heading) * pose.speed * dt;

  // body banks into the turn
  pose.roll = spring(pose.roll, clamp(delta, -0.5, 0.5) * 0.35, dt, 2.2);
  return dist;
}

function clampToScreen() {
  const mx = HALF_LEN, my = HALF_HGT;
  if (pose.x < mx) { pose.x = mx; pose.heading = 0; pose.speed *= 0.5; }
  if (pose.x > W - mx) { pose.x = W - mx; pose.heading = Math.PI; pose.speed *= 0.5; }
  if (pose.y < my + 30) { pose.y = my + 30; pose.speed *= 0.7; }
  if (pose.y > H - my) { pose.y = H - my; pose.speed *= 0.7; }
}

function clampToScreenLegacy() {
  const m = MARGIN * 0.72;
  if (pose.x < m) { pose.x = m; pose.heading = 0; pose.speed *= 0.6; }
  if (pose.x > W - m) { pose.x = W - m; pose.heading = Math.PI; pose.speed *= 0.6; }
  if (pose.y < m) { pose.y = m; pose.heading = Math.PI * 0.5; pose.speed *= 0.6; }
  if (pose.y > H - m) { pose.y = H - m; pose.heading = -Math.PI * 0.5; pose.speed *= 0.6; }
}

function updateState(dt) {
  state.t += dt;
  const t = now();

  switch (state.name) {
    case S.REST: {
      // station-keeping: she floats near the anchor, never fully frozen
      const c = state.home || nearestCorner();     // where you put her wins over a corner
      aim.x = c.x + Math.sin(t * 0.35) * 7;
      aim.y = c.y + Math.cos(t * 0.28) * 5;
      const d = steer(dt, aim.x, aim.y, 0.28);
      if (d < 26 && state.t > 3) pose.speed = spring(pose.speed, 2.5, dt, 2);
      if (t > state.until) {
        if (t > (state.nextTrick || 0)) {
          state.nextTrick = t + rand(35, 70);   // rare, and never back to back
          pickTrick();
        } else goExplore();
      }
      break;
    }

    case S.SWIM: {
      const d = steer(dt, aim.x, aim.y, 1);
      if (d < 40 || t > state.until) goRest();
      break;
    }

    case S.PATROL: {
      // sweep across, turn, sweep back: the back-and-forth she asked for
      const y = H * 0.62 + Math.sin(now() * 0.3) * 40;
      if (state.patrolDir > 0) {
        aim.x = W - HALF_LEN - 60; aim.y = y;
        if (pose.x > W - HALF_LEN - 90) state.patrolDir = -1;
      } else {
        aim.x = HALF_LEN + 60; aim.y = y;
        if (pose.x < HALF_LEN + 90) state.patrolDir = 1;
      }
      steer(dt, aim.x, aim.y, 1);
      if (t > state.until) goRest();
      break;
    }

    case S.CIRCLE: {
      state.circleT += dt;
      const a = state.circleT * 0.55 * state.circleDir;
      aim.x = W * 0.5 + Math.cos(a) * 210;
      aim.y = H * 0.5 + Math.sin(a) * 105;
      steer(dt, aim.x, aim.y, 0.85);
      pose.roll = state.circleDir * 0.18;
      if (t > state.until) goRest();
      break;
    }

    case S.FACE: {
      // held: stay exactly where she was clicked
      if (held && state.anchor) { aim.x = state.anchor.x; aim.y = state.anchor.y; }
      const d = steer(dt, aim.x, aim.y, held ? 0.15 : 0.5);
      if (d < 30) pose.speed = spring(pose.speed, 1.5, dt, 2.4);
      // phases for an unclicked look: 0-0.4 slow, 0.4-1.5 turn, 1.5-2.2 curious
      if (held) {
        pose.jaw = spring(pose.jaw, 0.34, dt, 4);          // mouth open for you
      } else if (state.t < 0.4) pose.jaw = spring(pose.jaw, 0.12, dt, 4);
      else if (state.t < 1.5) pose.jaw = spring(pose.jaw, 0.5, dt, 4);
      else if (state.t < 2.2) pose.jaw = spring(pose.jaw, 0.85, dt, 4);
      else if (state.t < 9.0) {
        // slow, deliberate sweep: 3.5 s left, 3.5 s right, as if looking at you
        pose.jaw = spring(pose.jaw, 0.30, dt, 4);
        const baseX = state.anchor ? state.anchor.x : W * 0.5;
        aim.x = baseX + Math.sin((state.t - 2.2) * 0.9) * 26;
      } else pose.jaw = spring(pose.jaw, 0.26, dt, 3);
      break;
    }

    case S.DEPART: {
      const d = steer(dt, aim.x, aim.y, 1);
      pose.jaw = spring(pose.jaw, 0, dt, 4);
      if (d < 50 || state.t > 6) goRest();
      break;
    }

    case S.FIG8: {
      // one full figure-eight: x sweeps once, y twice — a proper crossing path
      state.trickT += dt;
      const a = (state.trickT / 9.0) * Math.PI * 2;
      const ax = W * 0.32;                 // nearly full width: an infinity across the screen
      const ay = H * 0.22;
      aim.x = state.cx + Math.sin(a) * ax;
      aim.y = state.cy + Math.sin(a * 2) * ay * 0.5;
      steer(dt, aim.x, aim.y, 1.05);
      pose.roll = Math.cos(a) * 0.14;
      if (state.trickT > 9.4) { pose.roll = 0; enter(S.FACE); }
      break;
    }

    case S.LOOP: {
      // a big vertical O, nose up the far side and over the top
      state.trickT += dt;
      const a = (state.trickT / 7.4) * Math.PI * 2;
      const ax = W * 0.30;                 // a big O, not a small circle
      const ay = H * 0.30;
      aim.x = state.cx + Math.cos(a) * ax;
      aim.y = state.cy + Math.sin(a) * ay;
      steer(dt, aim.x, aim.y, 1.1);
      pose.roll = -Math.sin(a) * 0.18;
      if (state.trickT > 7.8) { pose.roll = 0; enter(S.FACE); }
      break;
    }

    case S.ROLL: {
      // one slow revolution around her long axis, while still drifting forward
      const p = Math.min(1, state.t / 2.4);
      const e = p * p * (3 - 2 * p);
      state.spin = -e * Math.PI * 2;
      steer(dt, aim.x, aim.y, 0.55);
      if (state.t > 2.6) {
        state.spin = 0;
        enter(S.SWIM);
        state.until = now() + rand(20, 40);
      }
      break;
    }

    case S.CROSS: {
      const other = state.other;
      if (!other) {                          // wait until the other screen can draw her
        pose.speed = spring(pose.speed, 8, dt, 2);
        if (state.t > 10) goExplore();
        break;
      }
      const horizontal = state.side === 'left' || state.side === 'right';
      const far = state.side === 'right' || state.side === 'down' ? 1 : -1;
      const gone = HALF_LEN * depthScale(pose.depth) + 20;
      const out = horizontal
        ? (far > 0 ? pose.x > W + gone : pose.x < -gone)
        : (far > 0 ? pose.y > H + gone : pose.y < -gone);
      if (!out) {
        // stay at a height (or width) that exists on both screens
        const tx = horizontal ? (far > 0 ? W * 2 : -W)
          : clamp(pose.x, other.dx + HALF_LEN, other.dx + other.w - HALF_LEN);
        const ty = horizontal ? clamp(pose.y, other.dy + HALF_HGT, other.dy + other.h - HALF_HGT)
          : (far > 0 ? H * 2 : -H);
        steer(dt, tx, ty, 2.2, 1.8);
      } else if (!state.asked) {
        state.asked = true;
        window.pet.cross(state.side);
      }
      if (state.t > 30) goExplore();         // gave up: that screen may be gone
      break;
    }

    case S.ARRIVE: {
      const d = steer(dt, aim.x, aim.y, 1.8, 1.5);
      if (d < 60 || state.t > 12) goRest();
      break;
    }

    case S.ACT: {
      act.dt = dt;
      act.pitch = act.bend = act.swing = act.jaw = undefined;
      act.def.step(act, orcaView, state.t, dt);
      pose.jaw = spring(pose.jaw, act.jaw || 0, dt, 8);
      if (act.done || state.t > act.def.dur) {
        const quiet = act.def.rest;
        state.spin = 0;
        if (quiet) goRest(); else goExplore();
      }
      break;
    }

    case S.SETTLE: {
      pose.speed = spring(pose.speed, 0, dt, 3);
      pose.jaw = spring(pose.jaw, 0, dt, 4);
      if (state.t > 2.2) {
        state.home = { x: pose.x, y: pose.y };
        enter(S.REST);
        state.until = now() + rand(60, 120);
      }
      break;
    }

    case S.DRAG:
      pose.speed = spring(pose.speed, 0, dt, 6);
      break;
  }

  if (state.name !== S.FACE && state.name !== S.ACT) pose.jaw = spring(pose.jaw, 0, dt, 3);
  if (state.name !== S.CROSS && state.name !== S.ARRIVE) clampToScreen();
}

// ---------------------------------------------------------------- render loop
let last = now();
let swimPhase = 0;
let frozen = false;         // test hook: stop the steering so a pose can be inspected
const proj = new THREE.Vector3();

// pose.x/y are screen pixels: cast through that pixel onto the z=0 plane so she is drawn
// exactly where the logic (corners, dragging, clicks) thinks she is.
const placeRay = new THREE.Raycaster();
const placeNdc = new THREE.Vector2();
const swimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
function placeAt(px, py, out) {
  placeNdc.set((px / W) * 2 - 1, -(py / H) * 2 + 1);
  placeRay.setFromCamera(placeNdc, camera);
  placeRay.ray.intersectPlane(swimPlane, out);
}

// frames per second as [active, resting]
const FPS = { eco: [20, 12], balanced: [30, 20], smooth: [60, 30] };
let perf = 'balanced';
if (window.pet && window.pet.onPerf) {
  window.pet.onPerf((name) => {
    if (!FPS[name]) return;
    perf = name;
    renderer.setPixelRatio(name === 'smooth' ? Math.min(window.devicePixelRatio, 1.5) : 1);
    renderer.setSize(W, H, false);
  });
}

const AXIS_Y = new THREE.Vector3(0, 1, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
const qTurn = new THREE.Quaternion();
let paused = false;
if (window.pet && window.pet.onPaused) window.pet.onPaused((on) => { paused = on; });

function frame() {
  const t = now();
  // fewer frames while resting, none while hidden: saves battery and fan
  const [active, resting] = FPS[perf];
  const fps = state.name === S.REST ? resting : active;
  if (paused || t - last < 1 / fps - 0.004) {
    if (paused) last = t;
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(0.1, t - last);       // allows the low frame rates to keep real speed
  last = t;

  if (!frozen && state.name !== S.DRAG) updateState(dt);
  const depthGap = (frozen || state.name === S.DRAG) ? 0 : depthAim - pose.depth;
  pose.depth += depthGap * (1 - Math.exp(-0.3 * dt));      // slow, so it reads as swimming

  uniforms.uTime.value = t;
  // tail beat rate follows her speed: ~0.22 Hz resting, ~0.55 Hz cruising
  const speedRatio = Math.min(1.5, pose.speed / CRUISE);
  swimPhase += dt * (1.4 + 2.0 * speedRatio);
  // if something interrupted a roll, ease back upright
  if (state.spin && state.name !== S.ROLL && !(act && act.def.spins)) {
    state.spin = Math.abs(wrapAngle(state.spin)) < 0.02 ? 0 : spring(wrapAngle(state.spin), 0, dt, 3);
  }
  uniforms.uPhase.value = swimPhase;
  uniforms.uSwing.value = act && act.swing !== undefined ? act.swing : 0.45 + 0.65 * speedRatio;
  uniforms.uSwim.value = spring(uniforms.uSwim.value, state.name === S.FACE ? 0.45 : 1, dt, 1.6);
  uniforms.uJawOpen.value = clamp(pose.jaw * 3, 0, 1);
  // while you have her attention she tilts her head one way, then the other
  const looking = held && state.name === S.FACE;
  const sway = looking ? Math.sin(state.t * 1.5) : 0;
  uniforms.uTilt.value = spring(uniforms.uTilt.value, sway * 0.55, dt, 5);
  uniforms.uBend.value = pose.bend + ((act && act.bend) || 0);

  if (pivot) {
    // heading -> visual yaw: nose right at -π/2, nose left at +π/2, head-on at 0
    // in FACE she turns her whole body toward the camera; otherwise yaw follows travel
    // swimming away turns her tail toward you, coming back turns her nose toward you
    const away = clamp(depthGap * 1.8, -0.6, 0.6);
    const sideYaw = (Math.cos(pose.heading) >= 0 ? 1 : -1) * (Math.PI * 0.5 + away);
    const targetYaw = state.name === S.FACE ? Math.PI * 0.10 : sideYaw;
    const yawRate = state.name === S.FACE ? 3.4 : 1.6;
    const dyaw = wrapAngle(targetYaw - pose.yaw);
    pose.yaw = wrapAngle(pose.yaw + dyaw * (1 - Math.exp(-yawRate * dt)));
    const yaw = pose.yaw;
    placeAt(pose.x, pose.y, root.position);
    // nose up when climbing, down when diving; then yaw; then roll around her own length
    const climb = -Math.sin(pose.heading) * Math.min(1, pose.speed / CRUISE);
    const posed = act && act.pitch !== undefined;
    pose.pitch = spring(pose.pitch, posed ? act.pitch : climb * 0.5, dt, posed ? 7 : 2);
    root.quaternion.setFromAxisAngle(AXIS_Z, pose.pitch * Math.sin(yaw))
      .multiply(qTurn.setFromAxisAngle(AXIS_Y, yaw))
      .multiply(qTurn.setFromAxisAngle(AXIS_Z, (state.spin || 0) - pose.roll * 0.5));
    root.scale.setScalar(depthScale(pose.depth));
  }

  // bubble follows the head, projected from 3D so it tracks her through turns
  if (pivot) {
    headPoint.set(0, bodySize.y * 0.35, bodySize.z * 0.4);
    pivot.localToWorld(headPoint);
    proj.copy(headPoint).project(camera);
    const sx = (proj.x * 0.5 + 0.5) * W;
    const sy = (-proj.y * 0.5 + 0.5) * H;
    bubble.style.left = clamp(sx, 180, W - 180).toFixed(1) + 'px';
    bubble.style.top = Math.max(180, sy - 58).toFixed(1) + 'px';
    const scale = clamp(0.55 + 180 / Math.max(300, sy + 420), 0.62, 0.86);
    bubble.style.transform = `translate(-50%, -100%) scale(${scale.toFixed(3)})`;
  }

  // report her screen rectangle ~12x a second; the main process uses it for click-through
  if (pivot && t - (window.__lastRect || 0) > 0.033) {
    window.__lastRect = t;
    const b = new THREE.Box3().setFromObject(pivot);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(
        i & 1 ? b.max.x : b.min.x,
        i & 2 ? b.max.y : b.min.y,
        i & 4 ? b.max.z : b.min.z
      ).project(camera);
      const sx = (v.x * 0.5 + 0.5) * W;
      const sy = (-v.y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy);
      x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
    }
    let rx = x0, ry = y0, rw = x1 - x0, rh = y1 - y0;

    // Her body and the card are reported as TWO rects, not one merged box: a merged box
    // would swallow clicks in the empty gap between her head and the card.
    const body = { x: rx, y: ry, w: rw, h: rh };
    let card = null;
    if (bubble.classList.contains('show')) {
      const br = bubble.getBoundingClientRect();
      if (br.width > 4 && br.height > 4) card = { x: br.left, y: br.top, w: br.width, h: br.height };
    }
    window.__centreX = rx + rw / 2;
    window.__centreY = ry + rh / 2;
    if (window.pet && window.pet.reportRect) window.pet.reportRect({ body, card });

    // contact shadow: an ellipse under the body, sized from what the camera sees
    const shadowEl = document.getElementById('shadow');
    if (shadowEl) {
      const sw = Math.max(70, rw * 0.70);
      const sh = Math.max(12, Math.min(34, rw * 0.10));
      shadowEl.style.width = sw.toFixed(0) + 'px';
      shadowEl.style.height = sh.toFixed(0) + 'px';
      shadowEl.style.left = (rx + rw / 2).toFixed(0) + 'px';
      shadowEl.style.top = (ry + rh + sh * 0.5).toFixed(0) + 'px';
      shadowEl.style.opacity = mirroring ? '0' : '0.5';     // it cannot span two screens
    }
  }

  if (pivot) feedWater(dt);
  fx.update(dt, W, H);
  skins.update(t, pose.speed);
  renderer.render(scene, camera);
  if (mirroring && pivot) sendMirror();
  requestAnimationFrame(frame);
}

// splash strength follows how fast she is really moving, and a quick tail draws a ribbon
let lastTail = null, lastSpot = null, bodySpeed = 0, wasAct = null;
function feedWater(dt) {
  const spot = { x: pose.x, y: pose.y };
  if (lastSpot) bodySpeed = spring(bodySpeed, Math.hypot(spot.x - lastSpot.x, spot.y - lastSpot.y) / dt, dt, 4);
  lastSpot = spot;
  fx.setPower(clamp(0.55 + bodySpeed / 220, 0.55, 1.7));
  const tail = orcaView.point(0, -0.47);
  // not while crossing monitors: the other screen does not draw the water
  const lively = !mirroring && state.name !== S.DRAG && state.name !== S.FACE;
  if (lastTail && lively && act === wasAct) {
    const v = Math.hypot(tail.x - lastTail.x, tail.y - lastTail.y) / dt;
    if (v > 95 && v < 1500) fx.ribbonPoint(tail.x, tail.y, v);
  }
  lastTail = tail;
  wasAct = act;
}

// everything the other window needs to draw the same picture
const MIRRORED = ['uTime', 'uSwim', 'uBend', 'uPhase', 'uSwing', 'uJawOpen', 'uTilt'];
function sendMirror() {
  window.pet.mirror({
    moved, W, H, speed: pose.speed,
    position: root.position.toArray(), turn: root.quaternion.toArray(),
    scale: root.scale.x, size: pivot.scale.x,
    uniforms: MIRRORED.map((k) => uniforms[k].value)
  });
}

// the same camera as the main window, looking at the part of the desk this screen covers
function drawMirror(m) {
  if (!pivot) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = m.W / m.H;
  camera.setViewOffset(m.W, m.H, m.dx, m.dy, w, h);
  root.position.fromArray(m.position);
  root.quaternion.fromArray(m.turn);
  root.scale.setScalar(m.scale);
  pivot.scale.setScalar(m.size);
  MIRRORED.forEach((k, i) => { uniforms[k].value = m.uniforms[i]; });
  root.updateMatrixWorld(true);
  skins.update(m.uniforms[0], m.speed);
  renderer.render(scene, camera);
}

if (MIRROR) {
  window.pet.onMirror(drawMirror);
  loaded.then(() => window.pet.mirrorReady());
} else requestAnimationFrame(frame);

// ---------------------------------------------------------------- input: click, drag
const bubble = document.getElementById('bubble');   // stays hidden until she is clicked

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function hitTest(cx, cy) {
  if (!pivot) return false;
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera(ndc, camera);
  const body = skins.hitMesh();       // only the plain body: lines and dots have huge hit areas
  if (!body) return false;
  // between the skeleton's ribs there is nothing to hit, so its whole outline counts
  if (skins.sparse()) return ray.ray.intersectsBox(new THREE.Box3().setFromObject(body));
  return ray.intersectObject(body, false).length > 0;
}

let over = false;
let press = null;        // {x, y, offsetX, offsetY, moved}
let lastClickAt = 0;
let lastClickPos = { x: 0, y: 0 };
const DRAG_PX = 6;

canvas.addEventListener('pointermove', (e) => {
  if (press) {
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (!press.moved && Math.hypot(dx, dy) > DRAG_PX) {
      press.moved = true;
      if (window.pet) window.pet.dragging(true);
      held = false;
      bubble.classList.remove('show');
      enter(S.DRAG);                 // cancel navigation immediately
      pose.speed = 0;
    }
    if (press.moved) {
      // follow the cursor with the original grab offset, lightly smoothed
      const tx = e.clientX - press.offsetX;
      const ty = e.clientY - press.offsetY;
      pose.x = spring(pose.x, clamp(tx, 40, W - 40), 1 / 60, 22);
      pose.y = spring(pose.y, clamp(ty, 40, H - 40), 1 / 60, 22);
      aim.x = pose.x; aim.y = pose.y;
    }
    return;
  }

  const inside = hitTest(e.clientX, e.clientY);
  if (inside !== over) {
    over = inside;
    if (window.pet) window.pet.hitTest(inside);
    document.body.style.cursor = inside ? 'grab' : 'default';
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;              // right button is for the menu
  const nearMiss = Math.hypot(e.clientX - window.__centreX, e.clientY - window.__centreY) < 22;
  const onBody = hitTest(e.clientX, e.clientY);
  if (!onBody && !nearMiss) return;
  press = { x: e.clientX, y: e.clientY, offsetX: e.clientX - pose.x, offsetY: e.clientY - pose.y, moved: false };
  canvas.setPointerCapture(e.pointerId);
  document.body.style.cursor = 'grabbing';
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!hitTest(e.clientX, e.clientY)) return;
  if (held) release();
  if (window.pet && window.pet.showMenu) window.pet.showMenu();
});

canvas.addEventListener('dblclick', (e) => {
  if (!hitTest(e.clientX, e.clientY)) return;
  const name = nextTrick();       // roll -> figure 8 -> loop -> roll ...
  console.log('trick:', name);
});

canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  if (window.pet && window.pet.releaseFocus) setTimeout(() => window.pet.releaseFocus(), 60);
  if (!press) return;
  const wasDrag = press.moved;
  press = null;
  document.body.style.cursor = over ? 'grab' : 'default';
  try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}

  if (wasDrag) {
    if (window.pet) window.pet.dragging(false);
    // released: this position is now the user's anchor and outranks corner preference
    enter(S.SETTLE);
    aim.x = pose.x; aim.y = pose.y;
    const edge = e.clientX >= W - 12 ? 'right' : e.clientX <= 12 ? 'left'
      : e.clientY >= H - 8 ? 'down' : e.clientY <= 8 ? 'up' : null;
    if (edge) goCross(edge);
  } else {
    if (held) release();            // click again: bubble away, she swims free
    else hold();                    // first click: bubble appears, she stays put
  }
});

// if the OS takes the pointer away mid-drag, put her down instead of leaving her stuck
canvas.addEventListener('pointercancel', () => {
  if (!press) return;
  press = null;
  if (window.pet) window.pet.dragging(false);
  if (state.name === S.DRAG) enter(S.SETTLE);
});

function resizeToViewport() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (pivot && window.__bodyLen) {
    HALF_LEN = fitScale() / 2;
  }
  layoutCorners();
  state.home = null;          // an old drop point may be off the new screen
}

window.addEventListener('resize', resizeToViewport);

window.addEventListener('click', (e) => {
  if (bubble.contains(e.target)) return;       // play / skip must not close the card
  if (held && e.target === canvas) {
    // canvas clicks are already handled above; this covers everything else in the window
    return;
  }
  if (held) release();
}, true);

window.addEventListener('mousedown', (e) => {
  if (!hitTest(e.clientX, e.clientY)) e.preventDefault();
});

// ---------------------------------------------------------------- Spotify surface
const sp = {
  title: document.getElementById('title'),
  artist: document.getElementById('artist'),
  status: document.getElementById('status'),
  dot: document.getElementById('dot'),
  art: document.getElementById('art'),
  prog: document.getElementById('prog'),
  tNow: document.getElementById('tNow'),
  tLeft: document.getElementById('tLeft')
};

function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

// Real data only: nothing here invents a track. Until Spotify is connected it says so.
window.__spotify = {
  update(t) {
    hasTrack = !!t;
    if (held) showBubble();
    else if (!hasTrack) bubble.classList.remove('show');
    if (!t) {
      sp.status.textContent = 'Waiting for music';
      sp.title.textContent = 'Nothing playing';
      sp.artist.textContent = 'Start a track in Spotify';
      sp.dot.classList.add('idle');
      sp.prog.style.width = '0%';
      return;
    }
    sp.title.textContent = t.title || 'Unknown track';
    sp.artist.textContent = t.artist || '';
    sp.status.textContent = t.playing ? 'Currently playing' : 'Paused';
    sp.dot.classList.toggle('idle', !t.playing);
    if (t.art) sp.art.innerHTML = `<img src="${t.art}" alt="">`;
    const pct = t.duration ? (t.progress / t.duration) * 100 : 0;
    sp.prog.style.width = clamp(pct, 0, 100) + '%';
    sp.tNow.textContent = fmt(t.progress);
    sp.tLeft.textContent = '-' + fmt((t.duration || 0) - (t.progress || 0));
  }
};
// Spotify is driven by the main process: it holds the tokens and polls the Web API.
// The card never invents a track — with no playback it says so honestly.
if (window.pet && window.pet.spotify) {
  window.pet.spotify.onUpdate((data) => {
    if (!data) {
      window.__spotify.update(null);
      return;
    }
    if (data.needsAuth) {
      sp.status.textContent = 'Reconnect needed';
      sp.title.textContent = 'Spotify session expired';
      sp.artist.textContent = 'Tray menu → Connect Spotify';
      sp.dot.classList.add('idle');
      return;
    }
    window.__spotify.update(data);
  });

  document.querySelectorAll('.controls button').forEach((b) => {
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const r = await window.pet.spotify.control(b.dataset.act);
      if (r && r.status === 403) {
        sp.status.textContent = 'Premium required';
        sp.artist.textContent = 'Spotify limits controls to Premium';
      }
    });
  });

  window.pet.spotify.status().then((s) => {
    if (!s.connected) {
      sp.title.textContent = 'Not connected';
      sp.artist.textContent = s.hasClientId ? 'Tray → Connect Spotify' : 'Add spotify.json, then connect';
    }
  }).catch(() => {});
}

window.__spotify.update(null);

document.querySelectorAll('.controls button').forEach((b) => {
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
});

// ---------------------------------------------------------------- test hooks
window.__orca = {
  state: () => ({ name: state.name, pose: { ...pose }, aim: { ...aim }, jaw: pose.jaw }),
  force: (n) => enter(n),
  goRest, goExplore, goCircle, faceViewer, depart,
  hitTest,
  setBackdrop: (on) => { scene.background = on ? new THREE.Color(0xcfdde6) : null; },
  setJaw: (v) => { pose.jaw = v; },
  // measure what the camera actually sees at each yaw: decisive for axis questions
  measureYaw: () => {
    const out = {};
    const saved = frozen; frozen = true;
    for (const y of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      root.rotation.set(0, y, 0);
      root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root);
      const pts = [];
      for (let i = 0; i < 8; i++) {
        pts.push(new THREE.Vector3(
          i & 1 ? b.max.x : b.min.x,
          i & 2 ? b.max.y : b.min.y,
          i & 4 ? b.max.z : b.min.z
        ).project(camera));
      }
      const xs = pts.map(q => (q.x * 0.5 + 0.5) * W);
      const ys = pts.map(q => (-q.y * 0.5 + 0.5) * H);
      out['yaw' + Math.round(y * 180 / Math.PI)] = [Math.round(Math.max(...xs) - Math.min(...xs)),
                                                     Math.round(Math.max(...ys) - Math.min(...ys))];
    }
    frozen = saved;
    return out;
  },
  freeze: (v) => { frozen = v; },
  hold, release, nextTrick, setSkin, perform,
  showCard: (on) => bubble.classList.toggle('show', on !== false), trickName: () => TRICKS[(trickIndex - 1 + TRICKS.length) % TRICKS.length].name,
  isHeld: () => held,
  spin: () => state.spin || 0,        // how far she is rolled over
  setHeading: (v) => { pose.heading = v; },
  setRoll: (v) => { pose.roll = v; },
  setDepth: (d) => { depthAim = d; pose.depth = d; },
  teleport: (x, y) => { pose.x = x; pose.y = y; aim.x = x; aim.y = y; }
};
state.nextTrick = now() + 25;
console.log('orca renderer ready');

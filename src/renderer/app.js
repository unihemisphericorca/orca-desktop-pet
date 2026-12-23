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
import { createEcho } from './echo.js';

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
  uTilt: { value: 0 }, uNod: { value: 0 }, uTail: { value: 0 }, uShape: { value: 0 }, uArch: { value: 0 }, uJawOpen: { value: 0 }, uJawLine: { value: new THREE.Vector4() }, uJawShape: { value: new THREE.Vector3() }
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

const skins = createSkins(uniforms, (box) => {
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

// The same, but with momentum: it gathers speed and slows down again, and never starts or stops at once.
// `key` keeps its place and speed. Higher `rate` is quicker.
const moving = {};
let momentum = true;          // test hook: off shows how she moved before
function flow(key, target, dt, rate) {
  const m = moving[key] || (moving[key] = { x: target, v: 0 });
  if (!momentum) { m.x = target; m.v = 0; return target; }
  const x = m.x - target, j = m.v + rate * x, e = Math.exp(-rate * dt);
  m.x = target + (x + j * dt) * e;
  m.v = (m.v - rate * j * dt) * e;
  return m.x;
}

// Where she is drawn: her worked-out place plus what is left of her momentum. When an action stops, turns or bounces
// her in an instant, the old speed carries on and dies away, so her path has no corners. Swimming steadily adds nothing.
const drift = { x: 0, y: 0, vx: 0, vy: 0, px: null, py: 0, pvx: 0, pvy: 0 };
function carry(dt, held) {
  const d = drift, first = d.px === null, vx = first ? 0 : (pose.x - d.px) / dt, vy = first ? 0 : (pose.y - d.py) / dt;
  const jumped = first || Math.hypot(vx - d.pvx, vy - d.pvy) > 1500;       // put somewhere else, not swimming there
  if (jumped || held || !momentum) { d.x = d.y = d.vx = d.vy = 0; }
  else {
    d.vx += d.pvx - vx; d.vy += d.pvy - vy;
    const w = 5.5, e = Math.exp(-w * dt);
    for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) { const j = d[v] + w * d[p]; d[p] = (d[p] + j * dt) * e; d[v] = (d[v] - w * j * dt) * e; }
  }
  d.px = pose.x; d.py = pose.y; d.pvx = jumped ? 0 : vx; d.pvy = jumped ? 0 : vy;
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
  REST: 'rest', SWIM: 'swim', CIRCLE: 'circle', FACE: 'face',
  DRAG: 'drag', SETTLE: 'settle', ROLL: 'roll', ACT: 'act', NUDGE: 'nudge', FOLLOW: 'follow', CROSS: 'cross', ARRIVE: 'arrive', ATTEND: 'attend', GOTO: 'goto'
};
const state = { name: S.SWIM, t: 0, until: 0, circleDir: 1, circleT: 0, anchor: null, spin: 0, nextTrick: 0 };

let act = null;          // the orca behaviour being performed, see actions.js
// what an action may override on any frame
const OVERRIDES = ['pitch', 'swing', 'swim', 'tail', 'nod', 'tilt', 'yaw', 'flip', 'jaw', 'depth', 'arch'];

function enter(name) {
  if (mirroring && name !== S.CROSS && name !== S.ARRIVE) endMirror();
  if (act && act.def.end) act.def.end(act, orcaView);
  if (state.name === S.NUDGE && name !== S.NUDGE) endNudge();
  if (state.name === S.FOLLOW && name !== S.FOLLOW) endFollow();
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

// ---------------------------------------------------------------- one body, one mind
// While you talk with her she wakes up and turns to you. Where you ask her to go, she goes.
let asleep = false;          // you told her to sleep; only talking to her again wakes her
const DOZY = ['nap', 'breathe', 'float', 'yawn', 'stretch', 'glide'];

// wake: you are speaking to her (not just her own answer arriving)
function attend(wake) {
  if (press || (asleep && !wake)) return;
  if (state.name === S.ATTEND) { state.until = now() + 12; return; }
  const idle = [S.REST, S.SWIM, S.CIRCLE, S.SETTLE].includes(state.name)
    || (state.name === S.ACT && DOZY.some((n) => act.def === ACTIONS[n]));
  if (!idle) return;                  // busy with something you asked for, or a reminder
  asleep = false;
  held = false;
  bubble.classList.remove('show');
  enter(S.ATTEND);
  state.anchor = { x: pose.x, y: pose.y };
  depthAim = 0.15;
  state.until = now() + 12;
}

// "middle", "top left" and so on, as a place on this screen
function spotFor(words) {
  const mx = Math.max(MARGIN, HALF_LEN), my = Math.max(MARGIN, HALF_HGT + 30);
  return {
    x: words.includes('left') ? mx : words.includes('right') ? W - mx : W / 2,
    y: words.includes('top') ? my : words.includes('bottom') ? H - my : H / 2
  };
}

// "goto:middle" swims there and stays; "goto:middle@left" crosses to that screen first
function goTo(order) {
  const [words, side] = order.split('@');
  if (side) {
    if (goCross(side)) state.pending = 'goto:' + words;
    return;
  }
  enter(S.GOTO);
  state.target = spotFor(words);
  depthAim = words === 'near' ? 0 : 0.2;
}

// what she does on her own. The quieter behaviours, so she does not distract you.
const OWN_ACTIONS = ['breathe', 'breathe', 'breathe', 'echolocate', 'spyhop', 'roll', 'circle', 'glide', 'float', 'stretch', 'nap'];
const NIGHT_ACTIONS = ['nap', 'nap', 'nap', 'float', 'yawn', 'breathe'];
const MUSIC_ACTIONS = ['dance', 'dance', 'happy', 'doubleroll', 'corkscrew', 'roll'];

let moods = true;
let musicPlaying = false;
if (window.pet && window.pet.onMoods) window.pet.onMoods((on) => { moods = on; });

function mood() {
  if (!moods) return 'calm';
  if (musicPlaying) return 'playful';
  const hour = new Date().getHours();
  return hour >= 22 || hour < 6 ? 'sleepy' : 'calm';
}

// ---------------------------------------------------------------- focus timer and reminders
const THOUGHTS = [['\u{1F4A7}', 'Drink some water', 'happy'], ['\u{1F9D8}', 'Check your posture', 'curious'], ['\u2615', 'Take a little break', 'playful']];
const echo = createEcho(document.getElementById('echo'));   // how her words look: reminders use it now, chat will
const cardEcho = createEcho(document.getElementById('cardEcho'), { ringsOnly: true });   // rings behind the music card
let cardShown = false;
let cardMood = '';
let focusing = false;
let after = [];              // actions to play one after another

// she stops, looks at you and thinks about it until you click her
function nudge(first = 0) {
  if (press) return;
  held = false;
  bubble.classList.remove('show');
  enter(S.NUDGE);
  state.first = first;
  state.anchor = { x: pose.x, y: pose.y };
  depthAim = 0.1;
}

// reminders now speak through the echo field, one after another until you click her
let thoughtKey = -1;
function showThought() {
  if (state.t <= 1.2) return;
  const key = (state.first + Math.floor(state.t / 4)) % THOUGHTS.length;
  if (key === thoughtKey) return;
  thoughtKey = key;
  const [icon, words, mood] = THOUGHTS[key];
  echo.say(words, mood, { icon, hold: true });
}

function endNudge() {
  thoughtKey = -1;
  echo.hush();
  if (window.pet && window.pet.nudgeDone) window.pet.nudgeDone();
}

// work time: off to a corner to sleep, well out of your way
function settleToSleep() {
  goRest();
  depthAim = 0.65;
  state.until = now() + 7;
}

function playNext() {
  const name = after.shift();
  if (name === 'break') nudge(2);
  else perform(name);
}

if (window.pet && window.pet.onFocus) {
  window.pet.onFocus((what) => {
    focusing = what === 'start';
    after = [];
    if (what === 'start') settleToSleep();
    if (what === 'stop') goExplore();
    if (what === 'done') {                   // celebrate, then suggest the break
      after = ['doubleroll', 'dance', 'break'];
      perform('happy');
    }
  });
  window.pet.onNudge(() => nudge(0));
}

// ---------------------------------------------------------------- following the pointer
// Like a classic desktop pet she notices, chases, waits beside you, dozes off and wakes up.
// Like a real swimmer her body goes where her nose points: lead her up and back and she
// loops over, belly up because the path took her there, then rolls upright once she is level.
const FOLLOW_SECONDS = 180;       // she goes back to her own business after this
const FOLLOW_IDLE = 90;           // or after your pointer has rested this long
const RIGHTING = 1.5;             // seconds to roll from belly up to upright
let pointer = null;               // where your pointer is, while she follows it
let follow = null;                // what she is feeling about it, see startFollow
if (window.pet && window.pet.onPointer) window.pet.onPointer((at) => { pointer = at; });

// which way her nose is tipped, seen from the side she is showing (1 right, -1 left)
const tipOf = (heading, side) => wrapAngle(side > 0 ? -heading : Math.PI + heading);

function startFollow() {
  if (state.name === S.FOLLOW) return;
  enter(S.FOLLOW);
  pointer = null;
  // mood: notice, chase, wait or doze. swing, swim, nod, tilt, arch pose the body
  follow = { mood: 'notice', t: 0, still: 0, seen: null, side: Math.sin(pose.yaw) >= 0 ? 1 : -1,
    upside: 0, righting: 0, arc: null, woke: false };
  depthAim = 0.35;
  window.pet.follow(true);
}

// belly up facing one way is the same pose as upright facing the other, rolled half over
function turnedOver() {
  follow.side = -follow.side;
  pose.yaw = follow.side * Math.PI / 2;
  pose.pitch = wrapAngle(Math.PI - pose.pitch);
}

function endFollow() {
  window.pet.follow(false);
  // leaving while belly up: keep the same pose, then let the usual easing roll her upright
  if (Math.cos(pose.pitch) < 0) { turnedOver(); state.spin = wrapAngle(state.spin + Math.PI); }
}

function feel(mood) {
  if (follow.mood === mood) return;
  follow.woke = follow.mood === 'doze';
  follow.mood = mood;
  follow.t = 0;
}

// like steer(), but she keeps her speed through a turn, so the path is a smooth curve
function glideToward(dt, x, y, hurry) {
  const delta = wrapAngle(Math.atan2(y - pose.y, x - pose.x) - pose.heading);
  // asked to turn right round, she goes over the top
  const turn = Math.abs(delta) > 2.4 ? (Math.cos(pose.heading) >= 0 ? -1 : 1) : clamp(delta * 2, -1, 1);
  pose.heading = wrapAngle(pose.heading + turn * 1.25 * dt);
  pose.speed = spring(pose.speed, CRUISE * clamp(hurry, 1, 1.8), dt, 1.6);
  pose.x += Math.cos(pose.heading) * pose.speed * dt;
  pose.y += Math.sin(pose.heading) * pose.speed * dt;
  pose.roll = spring(pose.roll, 0, dt, 2);
}

function followPointer(dt) {
  const f = follow;
  f.t += dt;
  f.swing = f.swim = f.nod = f.tilt = f.arch = undefined;
  if (state.t > FOLLOW_SECONDS || f.still > FOLLOW_IDLE) return goExplore();
  if (!pointer) return;

  const moved = f.seen ? Math.hypot(pointer.x - f.seen.x, pointer.y - f.seen.y) : 0;
  if (moved > 6 || !f.seen) { f.seen = { x: pointer.x, y: pointer.y }; f.still = 0; } else f.still += dt;

  const dx = pointer.x - pose.x, dy = pointer.y - pose.y;
  const away = Math.hypot(dx, dy);
  const keep = HALF_LEN * depthScale(pose.depth) + 70;
  const far = away > keep + (f.mood === 'chase' ? 0 : 60);   // small wiggles do not set her off
  const lookUp = clamp(-dy / 320, -0.28, 0.28);
  let jaw = 0;

  if (f.mood === 'doze' && moved > 6) feel('notice');
  else if (f.mood === 'wait' && far) feel('notice');
  else if (f.mood === 'wait' && f.still > 14) feel('doze');
  else if (f.mood === 'notice' && f.t > (f.woke ? 1.3 : 0.55)) feel(far ? 'chase' : 'wait');
  else if (f.mood === 'chase' && away <= keep && f.still > 0.4) feel('wait');

  let tip = 0;                                  // where her nose should be tipped
  let over = 0;                                 // how far onto her back: 0 upright, π belly up
  let leap = 0;                                 // how far along a long arch, 0 to 1
  if (f.mood === 'chase') {
    // a long way to go: she takes it in an arch, up and over, like a porpoising orca
    const room = Math.min(pose.y, pointer.y) - HALF_HGT - 60;
    if (!f.arc && f.t <= dt && away > keep + 260 && Math.abs(dx) > Math.abs(dy) && room > 60) {
      f.arc = { x: pose.x, y: pose.y, high: Math.min(300, away * 0.4, room) };
    }
    let tx = pointer.x, ty = pointer.y;
    if (f.arc) {
      // how far along the line from where she started to the pointer: 0 to 1
      const lx = pointer.x - f.arc.x, ly = pointer.y - f.arc.y;
      leap = clamp(((pose.x - f.arc.x) * lx + (pose.y - f.arc.y) * ly) / Math.max(1, lx * lx + ly * ly), 0, 1);
      const next = leap + 0.16;
      if (next < 1 && away > keep + 40) {       // steer for a spot a little way up the curve
        tx = f.arc.x + lx * next;
        ty = f.arc.y + ly * next - f.arc.high * Math.sin(Math.PI * next);
      } else f.arc = null;
    }
    glideToward(dt, tx, ty, (away - keep * 0.5) / 150);
    // like a breaching orca: she turns onto her back as she rises, and back as she comes down
    if (f.arc) {
      const ease = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
      over = Math.PI * ease((leap - 0.1) / 0.32) * (1 - ease((leap - 0.56) / 0.28));
    }
    // burst and glide: a few strong beats, then she slides along without them
    const gliding = !f.arc && f.t % 3.2 > 2.2;
    f.swing = gliding ? 0.5 : 1.2;
    f.swim = gliding ? 0.25 : f.arc ? 1 - 0.75 * over / Math.PI : 1;   // quiet at the top, so the bow shows
    tip = tipOf(pose.heading, f.side);
  } else {
    pose.speed = spring(pose.speed, 0, dt, 1.4);       // coasts, does not stop dead
    pose.x += Math.cos(pose.heading) * pose.speed * dt;
    pose.y += Math.sin(pose.heading) * pose.speed * dt + Math.sin(state.t * 1.1) * 4 * dt;
    pose.roll = spring(pose.roll, 0, dt, 2);
    f.arc = null;
    const upright = Math.cos(pose.pitch) > 0 && !f.righting;
    if (upright && Math.abs(dx) > 40 && f.mood !== 'doze') {      // turns to face you
      f.side = Math.sign(dx);
      pose.heading = dx > 0 ? 0 : Math.PI;
    }
    tip = upright ? 0 : tipOf(pose.heading, f.side);
  }

  // her body swings round to where she is going, and curves the way she is turning
  const swung = wrapAngle(tip - pose.pitch) * (1 - Math.exp(-6 * dt));
  pose.pitch = wrapAngle(pose.pitch + swung);
  // in a long arch her whole body bows like a bridge, whichever way up she is
  f.arch = f.arc ? 0.2 * Math.sin(Math.PI * clamp(leap, 0.08, 0.92)) * Math.cos(state.spin)
    : clamp(-0.09 * swung / dt, -0.1, 0.11);

  // belly up and level again (or stopping): she rolls upright, as an orca would
  const upsideDown = Math.cos(pose.pitch) < -0.2;
  f.upside = upsideDown && (f.mood !== 'chase' || Math.abs(Math.cos(pose.heading)) > 0.85) ? f.upside + dt : 0;
  if (!f.righting && f.upside > (f.mood === 'chase' ? 2.2 : 0.4)) f.righting = dt;
  if (f.righting) {
    f.righting += dt;
    const k = clamp(f.righting / RIGHTING, 0, 1);
    state.spin = Math.PI * k * k * (3 - 2 * k);
    if (k === 1) { turnedOver(); state.spin = 0; f.righting = 0; f.upside = 0; }
  } else state.spin = spring(state.spin, over, dt, over ? 9 : 3);

  if (f.mood === 'notice') {
    f.nod = lookUp;
    f.tilt = 0.45 * Math.sign(dx || 1);                // "oh?"
    if (f.woke) jaw = f.t < 1 ? 0.25 : 0;              // a yawn first
  } else if (f.mood === 'wait') {
    f.nod = lookUp;
    f.tilt = Math.sin(state.t * 0.9) * 0.3;
  } else if (f.mood === 'doze') {
    f.swing = 0.2;
    f.swim = 0.4;
    f.nod = -0.12;
    if (f.t % 2.2 < dt) { const head = orcaView.point(0.14, 0.34); fx.snore(head.x, head.y); }
  }
  pose.jaw = spring(pose.jaw, jaw, dt, 5);
}

function pickTrick() {
  // once in a long while, something legendary: about one trick in thirty, never at night
  if (mood() !== 'sleepy' && Math.random() < 1 / 30) { const rare = Object.keys(ACTIONS).filter((n) => ACTIONS[n].legend); perform(rare[Math.floor(Math.random() * rare.length)]); return; }
  const list = { calm: OWN_ACTIONS, sleepy: NIGHT_ACTIONS, playful: MUSIC_ACTIONS }[mood()];
  perform(list[Math.floor(Math.random() * list.length)]);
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
  steer: (dt, x, y, speedScale, turnScale) => steer(dt, x, y, speedScale, turnScale),
  pointer: () => pointer,
  follow: (on) => { pointer = null; if (window.pet) window.pet.follow(on); },
  met: (what) => { if (window.pet && window.pet.met) window.pet.met(what); }
};

// sample lines for judging the echo field's look (menu: Expressions > Echo message)
const ECHO_SAMPLES = [
  ['Hehe, you came back! Want to go exploring today?', 'happy'],
  ["Actually, it's the other way around. I checked.", 'proud'],
  ["Hmph. I wasn't waiting for you. Okay, maybe a little.", 'sulk'],
  ["That sounds like a hard day. I'm right here.", 'sad'],
  ['Ooh, what if we turn that idea into a tiny prototype this afternoon?', 'excited']
];
let echoNext = 0;
function previewEcho() {
  const [text, mood] = ECHO_SAMPLES[echoNext++ % ECHO_SAMPLES.length];
  echo.say(text, mood);
}

// ---------------------------------------------------------------- her answers
// What she says back after you talk to her (Ctrl+Option+T). It all comes through the echo field.
const CHAT_PROBLEMS = {
  nokey: ["I'm not connected to my mind yet. Use Connect her mind in my menu.", 'shy'],
  badkey: ["My key doesn't fit anymore. Use Connect her mind again.", 'sad'],
  offline: ["I can't reach my thoughts. Is my little Hermes box running?", 'sad'],
  slow: ['My thoughts are taking too long. Try again in a moment?', 'sleepy'],
  error: ['Something went wrong in my head. Try once more?', 'sad']
};
if (window.pet && window.pet.onChatThinking) {
  // while she thinks: a few quiet rings, no words
  window.pet.onChatThinking(() => { attend(true); stopVoice(); echo.ambient(true, 'curious'); });
  window.pet.onChatReply((r) => {
    attend(false);
    if (r && r.ok) echo.say(r.text, r.mood);
    else {
      const [text, mood] = CHAT_PROBLEMS[r && r.reason] || CHAT_PROBLEMS.error;
      echo.say(text, mood);
    }
  });
}

// ---------------------------------------------------------------- her voice
// Speaking: her sentences arrive as audio and are played one after another; her mouth follows the sound.
// Listening: the microphone is open only while the "listening" sign is showing, and the sound is never saved.
let ac = null, analyser = null, loudness = null, playAt = 0, speakEpoch = 0, voiceJaw = 0, talking = false, lastSeen = false;
const voiceSources = new Set();
const analyserData = new Uint8Array(512);
function voiceCtx() {
  if (!ac) { ac = new AudioContext(); analyser = ac.createAnalyser(); analyser.fftSize = 512; loudness = ac.createGain(); analyser.connect(loudness); loudness.connect(ac.destination); }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
let wordTimers = [], micEndTimer = null;
function stopVoice() {
  wordTimers.forEach(clearTimeout); wordTimers = [];
  for (const s of voiceSources) { try { s.stop(); } catch (_) { /* already finished */ } }
  voiceSources.clear(); talking = false; playAt = 0; lastSeen = false;
}
function playChunk(c) {
  if (c.epoch < speakEpoch) return;                         // a sentence from something she was told to drop
  if (c.epoch > speakEpoch) { stopVoice(); speakEpoch = c.epoch; }
  const ctx = voiceCtx();
  const buf = ctx.createBuffer(1, c.samples.length, c.rate);
  buf.copyToChannel(c.samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf; src.connect(analyser);
  const at = Math.max(ctx.currentTime + 0.04, playAt);
  src.start(at); playAt = at + buf.duration;
  attend(false);
  if (c.text) {                                              // her words appear as this piece starts to sound
    wordTimers.push(setTimeout(() => {
      clearTimeout(micEndTimer);
      echo.say(c.text, c.mood, { over: buf.duration, hold: !c.last });
    }, Math.max(0, (at - ctx.currentTime) * 1000)));
  }
  if (c.n !== undefined) {
    echo.ambient(false);                                     // her thinking rings stop; no words are shown over the article
    // reading an article: say which sentence is sounding, so the page can follow
    wordTimers.push(setTimeout(() => window.pet.voice.started(c.epoch, c.n), Math.max(0, (at - ctx.currentTime) * 1000)));
  }
  voiceSources.add(src); talking = true; if (c.last) lastSeen = true;
  src.onended = () => {
    voiceSources.delete(src);
    if (voiceSources.size) return;
    talking = false;
    if (lastSeen) { lastSeen = false; if (window.pet && window.pet.voice) window.pet.voice.idle(); }   // she has finished
  };
}
// how open her mouth is, from how loud she is right now
function voiceMouth(dt) {
  let target = 0;
  if (talking && analyser) {
    analyser.getByteTimeDomainData(analyserData);
    let sum = 0;
    for (let i = 0; i < analyserData.length; i++) { const v = (analyserData[i] - 128) / 128; sum += v * v; }
    target = clamp(Math.sqrt(sum / analyserData.length) * 7, 0, 0.3);
  }
  voiceJaw = spring(voiceJaw, target, dt, 16);
}

let mic = null, micWanted = false, micOpening = false, waking = false;
// Keeping a Bluetooth headset's microphone open makes everything you hear sound like a phone call, so while she only
// waits for her name the Mac's own microphone is used instead, when there is one.
async function micChoice() {
  if (!waking) return {};
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const usual = all.find((d) => d.deviceId === 'default');
  const own = all.find((d) => d.deviceId !== 'default' && /built-?in|macbook|imac/i.test(d.label));
  return usual && own && /airpods|buds|bluetooth|headset|headphones|beats|bose|sony|jabra/i.test(usual.label) ? { deviceId: { exact: own.deviceId } } : {};
}
async function startMic() {
  micWanted = true;
  if (mic || micOpening) return;
  micOpening = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, ...(await micChoice()) } });
    const ctx = new AudioContext({ sampleRate: 16000 });
    const source = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    proc.onaudioprocess = (e) => window.pet.voice.audio(new Float32Array(e.inputBuffer.getChannelData(0)));
    const quiet = ctx.createGain(); quiet.gain.value = 0;        // keeps the node running without playing you back
    source.connect(proc); proc.connect(quiet); quiet.connect(ctx.destination);
    mic = { stream, ctx, proc };
    stream.getTracks()[0].onended = () => { stopMic(); if (waking) setTimeout(() => { if (waking) startMic(); }, 1500); };       // unplugged: use what is left
  } catch (_) {
    echo.say("I can't use the microphone. Allow it in System Settings, Privacy and Security, Microphone.", 'sad');
  }
  micOpening = false;
  if (!micWanted) stopMic();
}
function stopMic() {
  micWanted = false;
  if (!mic) return;
  mic.proc.disconnect();
  mic.stream.getTracks().forEach((t) => t.stop());
  mic.ctx.close();
  mic = null;
}
const VOICE_PROBLEMS = {
  notinstalled: ["My voice isn't installed yet. Use Install her voice in my menu.", 'shy'],
  nomic: ["I can't use the microphone. Allow it in System Settings, Privacy and Security, Microphone.", 'sad'],
  nospeech: ["I didn't hear anything. Try again?", 'sleepy'],
  'look-nowindow': ["I can't find a window to look at.", 'sleepy'],
  'look-guarded': ["That one is private, so I'm not looking.", 'shy'],
  'look-guarded-screen': ["Something private is open, so I won't look at the whole screen. Try just one window?", 'shy'],
  'look-nopermission': ["I need Screen Recording allowed for me in System Settings, Privacy and Security.", 'sad'],
  'look-ocrfailed': ["I couldn't read that one.", 'sad'],
  'read-nowindow': ["I can't find a window to read.", 'sleepy'],
  'read-guarded': ["That one is private, so I'm not reading it.", 'shy'],
  'read-noarticle': ["I can't find words to read here. Select the text and ask me again?", 'curious'],
  'read-nowords': ["I looked, but I can't find words in it.", 'curious'],
  'read-nofound': ["I can't find a file with that name. Open it and ask me again?", 'curious'],
  'read-nosongs': ["I can't see your playlists. Bring Spotify onto your screen and ask me again?", 'curious'],
  'read-notopen': ["I can't see that one open. Open it and ask me again?", 'curious'],
  'read-scanned': ["I looked at that PDF's pages, but I can't make out any words.", 'shy'],
  'read-webpdf': ["This website won't give me the PDF. Download it, open it, and ask me again?", 'shy'],
  'read-nofile': ["I can't open that file. Allow me to use that folder in System Settings, Privacy and Security, Files and Folders.", 'shy'],
  'read-notrust': ["I need Accessibility allowed for me in System Settings, Privacy and Security. Then ask me again.", 'shy'],
  'read-failed': ["I couldn't read that page just now.", 'sad'],
  'look-failed': ["I couldn't look just now.", 'sad']
};
if (window.pet && window.pet.voice) {
  window.pet.voice.onChunk(playChunk);
  window.pet.voice.onStop(stopVoice);
  window.pet.voice.onLower((on) => { if (loudness) loudness.gain.setTargetAtTime(on ? 0.45 : 1, ac.currentTime, on ? 0.02 : 0.2); });       // you may be speaking
  window.pet.voice.onListening((on) => {
    clearTimeout(micEndTimer);
    if (on) { attend(true); stopVoice(); startMic(); echo.hush(); echo.ambient(true, 'happy'); }        // just her aura and waves: she is listening
    else { if (!waking) stopMic(); micEndTimer = setTimeout(() => echo.ambient(false), 500); }         // words or a problem normally follow first
  });
  window.pet.voice.onHush(() => { clearTimeout(micEndTimer); stopVoice(); echo.ambient(false); echo.hush(); });
  window.pet.voice.onWake((on) => { waking = on; if (on) startMic(); else stopMic(); });
  window.pet.voice.onHeard((h) => { clearTimeout(micEndTimer); echo.say(h.text, 'neutral', { hold: true }); });
  window.pet.voice.onProblem((why) => { clearTimeout(micEndTimer); const [t, m] = VOICE_PROBLEMS[why] || VOICE_PROBLEMS.nospeech; echo.say(t, m); });
}

// everything the menu can ask for
function perform(name) {
  if (name === 'echoPreview') return previewEcho();       // only shows the look; she keeps swimming
  if (press) return;                    // not while you are holding her
  // a welcome-back nod must not cancel a reminder or wake her from a focus session
  if (name === 'greet' && (focusing || state.name === S.NUDGE || state.name === S.FOLLOW)) return;
  held = false;
  bubble.classList.remove('show');
  state.home = null;
  state.pending = null;
  asleep = name === 'sleep';
  if (name === 'sleep') return settleToSleep();
  if (name.startsWith('goto:')) return goTo(name.slice(5));
  if (name === 'screen') { goCross(sides[0]); return; }
  if (name === 'hello') return hold();
  if (name === 'explore') return goExplore();
  if (name === 'follow') return startFollow();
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

// ---------------------------------------------------------------- noticing things
// Only when she has nothing better to do: never while you hold her, talk to her, focus, or have told her to sleep.
const idleNow = () => !press && !held && !asleep && !focusing && !tucked && !talking && pivot && !frozen
  && ([S.REST, S.SWIM, S.CIRCLE].includes(state.name) || (state.name === S.ACT && DOZY.some((n) => act.def === ACTIONS[n])));
function react(name, more) {
  if (!idleNow()) return false;
  const home = state.home;                     // where you put her is still her place afterwards
  enter(S.ACT);
  act = { def: ACTIONS[name], dt: 0, home, ...more };
  depthAim = clamp(pose.depth, 0.15, 0.6);
  act.def.begin(act, orcaView);
  return true;
}
function windowOpened(w) {
  const from = { x: w.x + w.w / 2, y: w.y + w.h / 2 };
  const dx = Math.max(w.x - pose.x, 0, pose.x - w.x - w.w), dy = Math.max(w.y - pose.y, 0, pose.y - w.y - w.h);
  if (Math.hypot(dx, dy) > HALF_LEN + 40) { react('look', { from }); return; }
  // away from its middle, to wherever leaves the most room
  const mx = HALF_LEN + 10, my = HALF_HGT + 40;
  const to = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: clamp(pose.x + Math.cos(i * Math.PI / 4) * 380, mx, W - mx), y: clamp(pose.y + Math.sin(i * Math.PI / 4) * 380, my, H - my) }))
    .sort((a, b) => Math.hypot(b.x - from.x, b.y - from.y) - Math.hypot(a.x - from.x, a.y - from.y))[0];
  if (react('startle', { from, to })) orcaView.met({ startled: true });
}
let tucked = false;            // an app fills the screen: she is not drawn, but she still hears and speaks
if (window.pet && window.pet.onTuck) {
  window.pet.onTuck((on) => { tucked = on; document.getElementById('stage').classList.toggle('tucked', on); });
  window.pet.onWindow(windowOpened);
  window.pet.onHunt(() => { if (react('hunt')) orcaView.met({ hunting: true }); });
  window.pet.onVisit((kind) => { if (react({ herring: 'carousel', seal: 'sealhunt' }[kind] || 'visit', { kind })) orcaView.met({ came: kind }); });
}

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
  // 20-60 s as a rule; longer when sleepy, shorter when music is on
  state.until = now() + rand(20, 60) * ({ sleepy: 2, playful: 0.4 }[mood()] || 1);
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
  if (sides.length && !tucked && now() > nextCrossAt && Math.random() < 0.15) {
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

// ---------------------------------------------------------------- steering
function steer(dt, targetX, targetY, speedScale = 1, turnScale = 1) {
  const dx = targetX - pose.x;
  const dy = targetY - pose.y;
  const dist = Math.hypot(dx, dy);
  const wanted = Math.atan2(dy, dx);
  const delta = wrapAngle(wanted - pose.heading);

  // rate-limited turn: she always arcs into a new direction instead of sliding
  // and she leans into it: the turn itself builds up and eases off
  const maxTurn = TURN_RATE * turnScale;
  if (momentum) {
    pose.turn = spring(pose.turn || 0, clamp(delta * 5, -maxTurn, maxTurn), dt, 5 + 2 * turnScale);
    pose.heading = wrapAngle(pose.heading + pose.turn * dt);
  } else pose.heading = wrapAngle(pose.heading + clamp(delta, -maxTurn * dt, maxTurn * dt));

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
  const drag = state.name === S.FOLLOW ? 1 : 0.7;     // following, she slides along the edge
  if (pose.y < my + 30) { pose.y = my + 30; pose.speed *= drag; }
  if (pose.y > H - my) { pose.y = H - my; pose.speed *= drag; }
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
        if (asleep) { perform('nap'); asleep = true; }
        else if (focusing) perform('nap');
        else if (t > (state.nextTrick || 0)) {
          // rare, and never back to back; more often when music is on
          state.nextTrick = t + (mood() === 'playful' ? rand(15, 30) : rand(35, 70));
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
      // you clicked her: she stays exactly where she was
      if (state.anchor) { aim.x = state.anchor.x; aim.y = state.anchor.y; }
      const d = steer(dt, aim.x, aim.y, 0.15);
      if (d < 30) pose.speed = spring(pose.speed, 1.5, dt, 2.4);
      pose.jaw = spring(pose.jaw, 0.34, dt, 4);            // mouth open for you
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
      if (d < 60 || state.t > 12) {
        if (state.pending) perform(state.pending);
        else goRest();
      }
      break;
    }

    case S.GOTO: {
      const d = steer(dt, state.target.x, state.target.y, 1.5, 1.6);
      if (d < 50 || state.t > 20) {
        state.home = state.target;           // stay where you asked
        enter(S.REST);
        state.until = now() + 90;
      }
      break;
    }

    case S.ATTEND: {
      aim.x = state.anchor.x; aim.y = state.anchor.y;
      const d = steer(dt, aim.x, aim.y, 0.15);
      if (d < 30) pose.speed = spring(pose.speed, 1.5, dt, 2.4);
      if (talking || mic) state.until = now() + 6;
      if (t > state.until) {
        if (focusing) settleToSleep();
        else if (state.home) { enter(S.REST); state.until = now() + 60; }
        else goExplore();
      }
      break;
    }

    case S.ACT: {
      act.dt = dt;
      for (const k of OVERRIDES) act[k] = undefined;
      act.def.step(act, orcaView, state.t, dt);
      if (act.depth !== undefined) depthAim = act.depth;
      if (act.flip !== undefined) state.flip = act.flip;
      pose.jaw = spring(pose.jaw, act.jaw || 0, dt, 8);
      if (act.done || state.t > act.def.dur) {
        const quiet = act.def.rest, home = act.home;
        state.spin = wrapAngle(state.spin || 0);      // whatever is left of a roll eases out
        state.flip = wrapAngle(state.flip || 0);
        if (after.length) playNext();
        else if (focusing || asleep) settleToSleep();
        else if (home) { enter(S.REST); state.home = home; state.until = now() + 60; }
        else if (quiet) goRest(); else goExplore();
      }
      break;
    }

    case S.NUDGE: {
      aim.x = state.anchor.x; aim.y = state.anchor.y;
      const d = steer(dt, aim.x, aim.y, 0.15);
      if (d < 30) pose.speed = spring(pose.speed, 1.2, dt, 2.4);
      showThought();
      break;
    }

    case S.FOLLOW:
      followPointer(dt);
      break;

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

  if (state.name !== S.FACE && state.name !== S.ACT && state.name !== S.FOLLOW) pose.jaw = spring(pose.jaw, 0, dt, 3);
  // an action may take her off the edge on purpose
  if (state.name !== S.CROSS && state.name !== S.ARRIVE && !(act && act.offscreen)) clampToScreen();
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
// her body turns with momentum too, whichever way round the pose is described: the shortest turn from how she lies now
const qWant = new THREE.Quaternion(), qGap = new THREE.Quaternion(), turning = new THREE.Vector3(), gap = new THREE.Vector3();
let laid = false;
function turnBody(dt) {
  if (!momentum || !laid) { root.quaternion.copy(qWant); turning.set(0, 0, 0); laid = true; return; }
  qGap.copy(root.quaternion).multiply(qTurn.copy(qWant).invert());
  if (qGap.w < 0) qGap.set(-qGap.x, -qGap.y, -qGap.z, -qGap.w);
  const s = Math.hypot(qGap.x, qGap.y, qGap.z), k = s < 1e-6 ? 2 : 2 * Math.atan2(s, qGap.w) / s;
  gap.set(qGap.x * k, qGap.y * k, qGap.z * k);                       // how far off, as one turn
  const w = 12, e = Math.exp(-w * dt);
  const jx = turning.x + w * gap.x, jy = turning.y + w * gap.y, jz = turning.z + w * gap.z;
  turning.set((turning.x - w * jx * dt) * e, (turning.y - w * jy * dt) * e, (turning.z - w * jz * dt) * e);
  gap.set((gap.x + jx * dt) * e, (gap.y + jy * dt) * e, (gap.z + jz * dt) * e);
  const a = gap.length();
  root.quaternion.copy(qWant);
  if (a > 1e-6) root.quaternion.premultiply(qGap.setFromAxisAngle(gap.multiplyScalar(1 / a), a));
}
let paused = false;
let tuckedAt = 0;             // when she was last in view
if (window.pet && window.pet.onPaused) window.pet.onPaused((on) => { paused = on; });

function frame() {
  const t = now();
  // fewer frames while resting, none while hidden: saves battery and fan
  const [active, resting] = FPS[perf];
  const fps = tucked ? 12 : state.name === S.REST && turning.length() < 0.25 && Math.hypot(drift.vx, drift.vy) < 8 && pose.speed < 14 ? resting : active;      // still turning or gliding to a stop: every frame counts
  if (paused || t - last < 1 / fps - 0.004) {
    if (paused) last = t;
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(0.1, t - last);       // allows the low frame rates to keep real speed
  last = t;

  if (!frozen && state.name !== S.DRAG) updateState(dt);
  const depthGap = (frozen || state.name === S.DRAG) ? 0 : depthAim - pose.depth;
  // slow, so it reads as swimming; but if a stare is cut short she shrinks back promptly
  pose.depth += depthGap * (1 - Math.exp(-(pose.depth < 0 ? 2.5 : 0.3) * dt));

  uniforms.uTime.value = t;
  // tail beat rate follows her speed: ~0.22 Hz resting, ~0.55 Hz cruising
  const speedRatio = flow('speed', Math.min(1.5, pose.speed / CRUISE), dt, 6);
  swimPhase += dt * (1.4 + 2.0 * speedRatio);
  // if something interrupted a roll, ease back upright
  if (state.spin && state.name !== S.ROLL && state.name !== S.FOLLOW && !(act && act.def.spins)) {
    state.spin = Math.abs(wrapAngle(state.spin)) < 0.02 ? 0 : spring(wrapAngle(state.spin), 0, dt, 3);
  }
  uniforms.uPhase.value = swimPhase;
  // an action, or her reaction to your pointer, may pose the body
  const lead = act || (state.name === S.FOLLOW ? follow : null);
  // a real orca keeps much the same tail stroke at any cruising speed and beats faster instead
  uniforms.uSwing.value = flow('swing', lead && lead.swing !== undefined ? Math.min(lead.swing * 0.75, 1.15)
    : 0.4 + 0.5 * Math.min(1, speedRatio * 2.5) + 0.2 * speedRatio, dt, 7);
  const wave = lead && lead.swim !== undefined ? lead.swim : state.name === S.FACE ? 0.45 : state.name === S.NUDGE ? 0.35 : 1;
  uniforms.uSwim.value = momentum ? flow('swim', wave, dt, act ? 7 : 3) : spring(uniforms.uSwim.value, wave, dt, act ? 6 : 1.6);
  uniforms.uTail.value = momentum ? flow('tail', (act && act.tail) || 0, dt, 20) : spring(uniforms.uTail.value, (act && act.tail) || 0, dt, 14);
  uniforms.uNod.value = momentum ? flow('nod', (lead && lead.nod) || 0, dt, lead === act ? 10 : 6) : spring(uniforms.uNod.value, (lead && lead.nod) || 0, dt, lead === act ? 8 : 4);
  // a somersault cut short finishes turning back upright
  if (state.flip && !(act && act.flip !== undefined)) {
    state.flip = Math.abs(wrapAngle(state.flip)) < 0.02 ? 0 : spring(wrapAngle(state.flip), 0, dt, 4);
  }
  voiceMouth(dt);
  uniforms.uJawOpen.value = clamp(Math.max(pose.jaw, voiceJaw) * 2.5, 0, 0.85);     // not quite as wide as modelled
  // while you have her attention she tilts her head one way, then the other
  const looking = held && state.name === S.FACE;
  const sway = looking ? Math.sin(state.t * 1.5) : 0;
  // reminding you: the same head tilt, but slow
  const slow = state.name === S.NUDGE ? Math.sin(state.t * 0.8) * 0.5 : sway * 0.55;
  uniforms.uArch.value = momentum ? flow('arch', (lead && lead.arch) || 0, dt, 7) : spring(uniforms.uArch.value, (lead && lead.arch) || 0, dt, 4);
  uniforms.uTilt.value = momentum ? flow('tilt', lead && lead.tilt !== undefined ? lead.tilt : slow, dt, act ? 10 : 7) : spring(uniforms.uTilt.value, lead && lead.tilt !== undefined ? lead.tilt : slow, dt, act ? 10 : 5);
  uniforms.uBend.value = flow('bend', pose.bend, dt, 10);

  if (pivot) {
    // heading -> visual yaw: nose right at -π/2, nose left at +π/2, head-on at 0
    // in FACE she turns her whole body toward the camera; otherwise yaw follows travel
    // swimming away turns her tail toward you, coming back turns her nose toward you
    const away = clamp(depthGap * 1.8, -0.6, 0.6);
    const sideYaw = (Math.cos(pose.heading) >= 0 ? 1 : -1) * (Math.PI * 0.5 + away);
    const targetYaw = state.name === S.FOLLOW ? follow.side * Math.PI / 2 : act && act.yaw !== undefined ? act.yaw : state.name === S.NUDGE ? 0 : state.name === S.FACE || state.name === S.ATTEND ? Math.PI * 0.10 : sideYaw;
    const yawRate = state.name === S.FACE || state.name === S.ATTEND || state.name === S.NUDGE || (act && act.yaw !== undefined) ? 3.4 : 1.6;
    const dyaw = wrapAngle(targetYaw - pose.yaw);
    pose.yaw = wrapAngle(pose.yaw + dyaw * (1 - Math.exp(-yawRate * dt)));
    const yaw = pose.yaw;
    carry(dt, state.name === S.DRAG);
    placeAt(pose.x + drift.x, pose.y + drift.y, root.position);
    // nose up when climbing, down when diving; then yaw; then roll around her own length
    const climb = -Math.sin(pose.heading) * Math.min(1, pose.speed / CRUISE);
    const posed = act && act.pitch !== undefined;
    // while following, followPointer tips her itself, right round if need be
    if (state.name !== S.FOLLOW) pose.pitch = spring(pose.pitch, posed ? act.pitch : climb * 0.5, dt, posed ? 7 : 2);
    qWant.setFromAxisAngle(AXIS_Z, (pose.pitch + (state.flip || 0)) * Math.sin(yaw))
      .multiply(qTurn.setFromAxisAngle(AXIS_Y, yaw))
      .multiply(qTurn.setFromAxisAngle(AXIS_Z, (state.spin || 0) - pose.roll * 0.5));
    turnBody(dt);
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
    echo.update(dt, sx, sy, W, H);
    // the music card's rings come and go with the card; livelier while a song plays, drowsy when paused
    const cardOn = bubble.classList.contains('show');
    const cardWant = musicPlaying ? 'playful' : 'sleepy';
    if (cardOn !== cardShown || (cardOn && cardWant !== cardMood)) { cardShown = cardOn; cardMood = cardWant; cardEcho.ambient(cardOn, cardWant); }
    if (cardEcho.isOn()) {
      const br = bubble.getBoundingClientRect();
      cardEcho.update(dt, br.left + br.width / 2, br.top + br.height / 2, W, H);
    }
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
    if (window.pet && window.pet.reportRect) window.pet.reportRect(tucked ? { body: null, card: null } : { body, card });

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

  if (!tucked || t < tuckedAt + 0.7) {         // still fading, or in view
    fx.update(dt, W, H);
    renderer.render(scene, camera);
  }
  if (!tucked) tuckedAt = t;
  if (mirroring && pivot) sendMirror();
  requestAnimationFrame(frame);
}

// everything the other window needs to draw the same picture
const MIRRORED = ['uTime', 'uSwim', 'uBend', 'uPhase', 'uSwing', 'uJawOpen', 'uTilt', 'uNod', 'uTail', 'uArch'];
function sendMirror() {
  window.pet.mirror({
    moved, W, H,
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
      orcaView.met({ lifted: true });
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
  perform('roll');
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
    if (talking) window.pet.voice.hush();       // a click while she talks: quiet
    else if (state.name === S.NUDGE || state.name === S.FOLLOW) goExplore();     // click: back to swimming
    else if (held) release();       // click again: bubble away, she swims free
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

// beat bars: tall in the middle, each with its own pace, so the row ripples instead of marching
const beatsEl = document.getElementById('beats');
for (let i = 0; i < 34; i++) {
  const bar = document.createElement('i');
  const mid = 1 - Math.abs(i - 16.5) / 17;                       // 0 at the edges, 1 in the middle
  bar.style.setProperty('--h', (0.3 + 0.7 * mid * (0.55 + 0.45 * Math.random())).toFixed(2));
  bar.style.setProperty('--d', (0.32 + Math.random() * 0.5).toFixed(2) + 's');
  bar.style.setProperty('--o', (-Math.random()).toFixed(2) + 's');
  beatsEl.appendChild(bar);
}

// Real data only: nothing here invents a track. Until Spotify is connected it says so.
window.__spotify = {
  update(t) {
    hasTrack = !!t;
    musicPlaying = !!(t && t.playing);
    bubble.classList.toggle('playing', musicPlaying);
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
  goRest, goExplore,
  hitTest,
  setBackdrop: (on) => { scene.background = on ? new THREE.Color(0xcfdde6) : null; },
  setJaw: (v) => { pose.jaw = v; },
  freeze: (v) => { frozen = v; },
  momentum: (v) => { momentum = v; },
  actions: () => Object.keys(ACTIONS),
  body: () => { proj.copy(root.position).project(camera); return { x: (proj.x + 1) * W / 2, y: (1 - proj.y) * H / 2, q: root.quaternion.toArray(), u: ['uTail', 'uNod', 'uTilt', 'uArch', 'uSwing', 'uSwim'].map((k) => uniforms[k].value) }; },
  hold, release, setSkin, perform, nudge,
  say: (text, mood) => echo.say(text, mood),
  playVoice: (c) => playChunk(c),
  voiceJaw: () => voiceJaw,
  hush: () => echo.hush(),
  showCard: (on) => bubble.classList.toggle('show', on !== false),
  isHeld: () => held,
  spin: () => state.spin || 0,        // how far she is rolled over
  mood: () => (state.name === S.FOLLOW ? follow.mood : null),
  setHeading: (v) => { pose.heading = v; },
  setRoll: (v) => { pose.roll = v; },
  setDepth: (d) => { depthAim = d; pose.depth = d; },
  teleport: (x, y) => { pose.x = x; pose.y = y; aim.x = x; aim.y = y; }
};
state.nextTrick = now() + 25;
console.log('orca renderer ready');

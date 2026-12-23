// Things real orcas do. Each action runs for `dur` seconds; step() moves her and may set
// overrides on `a`: pitch (nose up is positive), swing (tail beat), swim (0 stops the body
// wave), tail and nod (only the tail or head bends), arch (bows the back), tilt, yaw (turn to face),
// flip, jaw.
// Her mouth stays shut unless an action sets jaw (only the fish bite does).
// The app passes in `o`, its view of the orca (see app.js).

import { LEGENDS } from './legends.js';
import { take, hold as holdMeal, drop } from './meal.js';

const smooth = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
// steady travel that gathers way at the start and loses it at the end
const glide = (v) => { const e = 0.14, c = Math.max(0, Math.min(1, v)), f = (x) => x < e ? x * x / (2 * e) : x - e / 2; return (c > 1 - e ? 1 - e - f(1 - c) : f(c)) / (1 - e); };
// eases from 0 up to 1 and back to 0 over the length of an action
const hold = (t, dur, edge = 0.8) => smooth(t / edge) * smooth((dur - t) / edge);
// how far she turns away from you: 0 = looking at you, 1 = tail toward you
const turned = (a, k) => a.dir * Math.PI * k;

// true once each time the run passes `at` seconds
function once(a, t, at) {
  const key = 'at' + at;
  if (t < at || a[key]) return false;
  a[key] = true;
  return true;
}

// face whichever side of the screen has more room, and remember where she started
function setUp(a, o) {
  a.dir = o.pose.x < o.W() * 0.5 ? 1 : -1;
  a.x0 = o.pose.x;
  a.y0 = o.pose.y;
  o.pose.heading = a.dir > 0 ? 0 : Math.PI;
}

const lowest = (o) => o.H() - o.halfH() - 20;

// she swims on with it in her mouth, slows, and swallows it
function carryOn(a, o, t) {
  if (!a.way) { const d = Math.cos(o.pose.heading) >= 0 ? 1 : -1, x = o.pose.x + d * 420; a.way = { x: x > o.W() - 160 || x < 160 ? o.pose.x - d * 420 : x, y: Math.min(lowest(o) - 40, Math.max(190, o.pose.y - 50)) }; }
  if (a.meal) { holdMeal(a, o); o.steer(a.dt, a.way.x, a.way.y, a.meal && a.meal.t > a.meal.held - 0.3 ? 0.5 : 1.5, 1.5); a.fed = t; } else { o.pose.speed *= 0.97; if (t - a.fed > 0.6) a.done = true; }
}

export const ACTIONS = {
  ...LEGENDS,
  // come up for air
  breathe: {
    dur: 5,
    begin(a, o) { setUp(a, o); a.top = Math.max(o.halfH() + 60, a.y0 - o.H() * 0.25); },
    step(a, o, t) {
      const up = smooth(t / 2);
      o.pose.y = lerp(a.y0, a.top, up) + (t > 3.4 ? smooth((t - 3.4) / 1.6) * 60 : 0);
      o.pose.x += a.dir * 18 * a.dt;
      o.pose.speed = 20;
      a.pitch = t < 1.8 ? 0.35 : t > 3.4 ? -0.3 : 0;
    }
  },

  // stand upright with the head out of the water to have a look around
  spyhop: {
    dur: 7,
    begin(a, o) { setUp(a, o); a.top = Math.max(o.halfLen() + 40, a.y0 - o.H() * 0.18); },
    step(a, o, t) {
      const out = smooth((t - 5.6) / 1.4);
      const k = smooth(t / 1.8) * (1 - out);
      o.pose.y = lerp(a.y0, Math.min(a.top, lowest(o)), k);
      o.pose.speed = 4;
      a.pitch = 1.38 * k;
      a.swing = 0.5;
      a.bend = Math.sin(t * 2.4) * 0.5;
    }
  },

  // the menu's Spyhop: she dives out of sight, then spyhops up from the bottom edge, huge and
  // side-on, showing only her front half or less, and holds you in her eye like prey. Then she
  // slides back down tail first, as orcas do, and swims in again from the side. Only from the menu: on her own she does the small spyhop
  // above, so nothing looms up unasked.
  stalk: {
    dur: 17,
    begin(a, o) { setUp(a, o); a.offscreen = true; },
    step(a, o, t) {
      if (t < 3.4) {                                   // down and gone
        o.pose.y = lerp(a.y0, o.H() + o.size() * 1.3, smooth(t / 2.4));
        o.pose.x += a.dir * 50 * a.dt;
        o.pose.speed = 55;
        a.pitch = -1.25 * smooth(t / 0.9);
        a.swing = 1.4;
        return;
      }
      if (once(a, t, 3.4)) {                           // out of sight: grow, and stand upright
        o.pose.depth = -4;
        o.pose.pitch = 1.45;
        o.pose.yaw = a.dir * Math.PI * 0.49;
        a.len = o.size();
        o.pose.x = o.W() / 2;
        a.below = o.H() + a.len * 0.65;
        a.up = o.H() + a.len * 0.1;                    // about 40% of her shows above the edge
      }
      o.pose.speed = 4;
      if (t < 13.6) {
        const stare = smooth((t - 6) / 1.2) * (1 - smooth((t - 10.6) / 0.6));
        // back down the way she came: still upright, tail first, gathering way as she slips under
        const down = Math.max(0, Math.min(1, (t - 11) / 2.4));
        const rise = smooth((t - 3.4) / 3) * (1 - down * down);
        // slow to surface, then creeping a little higher while she watches
        o.pose.y = lerp(a.below, a.up, rise) - smooth((t - 6.4) / 4.2) * rise * o.H() * 0.025;
        a.depth = -4;
        a.pitch = 1.45;
        a.yaw = a.dir * Math.PI * 0.49;                // side-on
        a.tilt = a.dir * 0.4 * stare;                  // the head swings round to fix on you
        a.nod = -0.16 * stare;                         // and lowers, to look down at you
        a.swim = 0.35 - 0.3 * stare;                   // everything else goes still
        a.swing = 0.5;
        return;
      }
      if (once(a, t, 13.6)) {                          // her usual size again, off to one side
        o.pose.depth = 0.3;
        o.pose.pitch = 0;
        o.pose.yaw = a.dir * Math.PI / 2;
        a.from = o.W() / 2 - a.dir * (o.W() / 2 + o.size() * 0.7);
        a.to = o.W() / 2 - a.dir * (o.W() / 2 - o.halfLen() - 140);
        o.pose.y = o.H() * 0.6;
        o.pose.x = a.from;
      }
      a.depth = 0.3;
      a.yaw = a.dir * Math.PI / 2;
      o.pose.speed = 55;
      o.pose.x = lerp(a.from, a.to, smooth((t - 13.6) / 3.4));
    }
  },

  // dive, then leap clear, bowed and on her back at the top, and come down on her side
  breach: {
    dur: 5.2,
    spins: true,
    begin(a, o) {
      setUp(a, o);
      a.base = Math.min(lowest(o), a.y0 + o.H() * 0.18);
      a.apex = Math.max(o.halfH() + 40, a.base - o.H() * 0.55);
    },
    step(a, o, t) {
      if (t < 1.4) {                                   // run-up
        o.pose.y = lerp(a.y0, a.base, smooth(t / 1.4));
        o.pose.x += a.dir * 40 * a.dt;
        a.pitch = -0.35;
        a.swing = 1.5;
      } else if (t < 3.8) {                            // in the air
        const p = (t - 1.4) / 2.4;
        o.pose.y = a.base - Math.sin(p * Math.PI) ** 1.45 * (a.base - a.apex);      // gathers way before she leaves the water
        o.pose.x += a.dir * (40 + 80 * Math.sin(p * Math.PI)) * a.dt;
        a.pitch = Math.cos(p * Math.PI) * 1.15;
        // over onto her back for the top of the leap, then on round to land on her side
        o.state.spin = Math.PI * smooth((p - 0.08) / 0.4) - (Math.PI - 1.5) * smooth((p - 0.68) / 0.32);
        // the whole body bows like a bridge, whichever way up she is; the tail goes quiet
        a.arch = 0.2 * Math.sin(p * Math.PI) * Math.cos(o.state.spin);
        a.swim = 1 - 0.75 * Math.sin(p * Math.PI);
      } else {                                         // splashdown
        a.pitch = 0;
        o.pose.x += a.dir * 40 * (1 - smooth((t - 3.8) / 1)) * a.dt;
        o.state.spin = 1.5 * (1 - smooth((t - 4) / 1.1));
      }
      o.pose.speed = 55;
    }
  },

  // travelling in low leaps, the fast way orcas cover distance
  porpoise: {
    dur: 6,
    begin(a, o) { setUp(a, o); a.base = Math.min(lowest(o), Math.max(a.y0, o.H() * 0.45)); },
    step(a, o, t) {
      const room = a.dir > 0 ? o.W() - o.halfLen() - a.x0 : a.x0 - o.halfLen();
      o.pose.x = a.x0 + a.dir * room * glide(t / 6);
      const cycle = t / 1.5, p = cycle % 1;
      const height = Math.min(o.H() * 0.2, 190);
      o.pose.y = lerp(a.y0, a.base, smooth(t / 0.5)) - Math.sin(p * Math.PI) ** 2 * height;      // skims under between leaps, no corner at the water
      a.pitch = Math.sin(p * TAU) * 0.6;
      a.swing = 1.4;
      o.pose.speed = 80;
    }
  },

  // lobtailing: she holds still while the tail alone rises and slaps down
  tailslap: {
    dur: 5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 0;
      a.pitch = 0;
      a.swim = 1 - hold(t, 5, 0.5);
      const cycle = ((t - 0.6) / 1.25) % 1;           // slow lift, quick slap
      const lift = cycle < 0.7 ? smooth(cycle / 0.7) : 1 - smooth((cycle - 0.7) / 0.15) * 1.35;
      a.tail = t > 0.6 && t < 4.35 ? lift * 0.85 : 0;
    }
  },

  // swimming upside down for the fun of it
  bellyup: {
    dur: 8,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.state.spin = Math.PI * smooth(t / 1.4) * (1 - smooth((t - 6.6) / 1.4));
      const x = a.dir > 0 ? o.W() - o.halfLen() - 20 : o.halfLen() + 20;
      o.steer(a.dt, x, a.y0, 0.8);
    }
  },

  // clicks bounce off things ahead: this is how orcas "see" with sound
  echolocate: {
    dur: 4,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 6;
      if (t > 0.9 && t < 3.2 && once(a, t, Math.floor(t * 4) / 4)) {
        const head = o.point(0.02, 0.5);
        o.fx.sonar(head.x, head.y, a.dir, o.size() * 0.9);
      }
    }
  },

  fish: {
    dur: 18,
    begin(a, o) {
      setUp(a, o);
      a.fish = { x: o.pose.x + a.dir * o.W() * 0.3, y: o.H() * (0.3 + Math.random() * 0.4), dir: a.dir, t: 0 };
      a.fish.x = Math.max(60, Math.min(o.W() - 60, a.fish.x));
      o.fx.setFish(a.fish);
    },
    step(a, o, t) {
      const f = a.fish;
      if (a.eaten !== undefined) {                     // chew, then done
        carryOn(a, o, t);
        return;
      }
      f.t = t;
      f.x += f.dir * 45 * a.dt;
      f.y += Math.sin(t * 3) * 30 * a.dt;
      if (f.x > o.W() - 60) f.dir = -1;
      if (f.x < 60) f.dir = 1;
      o.steer(a.dt, f.x, f.y, 2.4, 2.2);
      const head = o.point(-0.03, 0.46);
      const gap = Math.hypot(head.x - f.x, head.y - f.y);
      if (gap < o.size() * 0.14 || Math.hypot(o.pose.x - f.x, o.pose.y - f.y) < o.size() * 0.3 || t > 11) {
        a.eaten = t;
        o.fx.setFish(null); take(a, o, 'herring', 2.4, { from: { x: f.x, y: f.y } });
      }
    },
    end(a, o) { o.fx.setFish(null); drop(a, o); }
  },

  // orcas sleep with half the brain at a time, drifting slowly
  // ---- things she does because of something she noticed
  // Herring the Norwegian way, "carousel feeding" (Simila & Ugarte 1993; Domenici et al. 2000; docs/REAL-ORCAS.md): she swims round
  // and under the school until it packs into a ball, showing it her white belly, lunges to steer it, turns her tail to it,
  // slaps, and eats the stunned fish one by one. The rest get away.
  carousel: {
    dur: 50,
    spins: true,
    begin(a, o) {
      setUp(a, o);
      a.side = o.pose.x > o.W() / 2 ? -1 : 1;                // the school comes in from the far side
      a.home = { x: o.W() * (a.side < 0 ? 0.36 : 0.64), y: Math.min(o.H() - 230, Math.max(230, o.pose.y)) };
      a.c = { x: a.side < 0 ? -90 : o.W() + 90, y: a.home.y };
      a.r = 82; a.phase = 'come'; a.t0 = 0; a.round = 0; a.eaten = 0;
      a.school = { t: 0, alpha: 1, fish: Array.from({ length: 26 }, (_, i) => ({ seed: i * 2.4, q: Math.sqrt((i + 0.5) / 26), x: a.c.x, y: a.c.y, a: 0, size: 0.8 + (i * 7 % 5) * 0.07 })) };
      o.fx.setSchool(a.school);
    },
    step(a, o, t) {
      const S = a.school, dt = a.dt, since = t - a.t0, go = (p) => { a.phase = p; a.t0 = t; };
      S.t = t;
      // the living fish mill round the middle of their school; the tighter it is, the faster they turn
      for (const f of S.fish) {
        if (f.still) { f.y -= 5 * dt; f.x += Math.sin(t * 1.3 + f.seed) * 5 * dt; f.a += 0.25 * dt; continue; }
        const w = f.seed + t * (a.phase === 'away' ? 0 : 1.1 + 40 / a.r) * -a.side, r = a.r * f.q;
        const x = a.c.x + Math.cos(w) * r * 1.35, y = a.c.y + Math.sin(w) * r * 0.85 + Math.sin(t * 2 + f.seed) * 3;
        const dx = x - f.x, dy = y - f.y;
        if (dx * dx + dy * dy > 0.02) f.a = Math.atan2(dy, dx);
        f.x += dx * Math.min(1, dt * 7); f.y += dy * Math.min(1, dt * 7);
      }
      if (a.phase === 'come') {                               // in from the open water; she has heard them
        a.c.x += Math.sign(a.home.x - a.c.x) * Math.min(Math.abs(a.home.x - a.c.x), 170 * dt);
        if (t < 1) { a.swim = 0.4; o.pose.speed *= 0.95; a.nod = 0.1; } else o.steer(dt, a.home.x - a.side * 230, a.home.y, 2.8, 2.4);
        if (Math.abs(a.home.x - a.c.x) < 2 && since > 2.5) { a.round = Math.atan2((o.pose.y - a.c.y) / 0.62, o.pose.x - a.c.x); go('herd'); }
        return;
      }
      if (a.phase === 'herd') {
        a.round += 1.25 * dt * a.side;
        const lunge = Math.max(0, Math.sin((since - 1.5) * 1.7)) ** 6;      // now and then a slow lunge at them, to steer, not to bite
        const R = 215 - 60 * lunge;
        o.steer(dt, a.c.x + Math.cos(a.round + 0.5 * a.side) * R, a.c.y + Math.sin(a.round + 0.5 * a.side) * R * 0.62, 4.6, 3.4);
        o.state.spin = Math.PI * 0.55 * smooth(Math.sin(since * 1.3) * 2 - 0.6);      // the white belly
        a.swing = 1.2;
        a.r = Math.max(36, 82 - since * 6.2);
        if (since > 8.2) go('turn');
        return;
      }
      if (a.phase === 'turn') {                               // alongside, tail toward them
        const out = o.pose.x >= a.c.x ? 1 : -1;
        if (!a.out) a.out = out;
        const d = o.steer(dt, a.c.x + a.out * (a.r * 1.35 + o.size() * 0.5 + 8), a.c.y - 6, 3.6, 3.6);
        o.state.spin *= 1 - Math.min(1, 5 * dt);
        if (d < 34 || since > 2.6) { o.pose.heading = a.out > 0 ? 0 : Math.PI; go('slap'); }
        return;
      }
      if (a.phase === 'slap') {                               // flukes up, then down hard
        o.state.spin = 0; o.pose.speed *= 0.8; o.pose.heading = a.out > 0 ? 0 : Math.PI;
        a.swim = 0.1;
        a.tail = since < 0.7 ? 0.8 * smooth(since / 0.7) : since < 0.95 ? 0.8 - 1.7 * smooth((since - 0.7) / 0.22) : -0.9 * (1 - smooth((since - 0.95) / 0.6));
        if (since > 0.86 && !a.hit) {
          a.hit = true;
          o.fx.thud(a.c.x + a.out * a.r * 0.8, a.c.y, 150);
          const near = [...S.fish].sort((p, q) => (q.x - p.x) * a.out).slice(0, 5);
          near.forEach((f, i) => { f.still = true; f.x += a.out * 8; f.y += (i - 2) * 9; });
          a.stunned = near;
        }
        if (a.hit) { a.c.x -= a.out * 210 * dt; a.r = Math.min(120, a.r + 60 * dt); }
        if (since > 1.7) go('eat');
        return;
      }
      // the others are off, and she takes the stunned ones, one by one
      a.c.x -= a.out * 210 * dt; a.r = Math.min(120, a.r + 30 * dt);
      const f = a.stunned[0], full = a.meal && !holdMeal(a, o);       // one hangs from her mouth on the way to the next
      if (!full && (!f || since > 22)) { o.pose.speed *= 0.96; if (!a.end) a.end = t; if (t - a.end > 1.2) a.done = true; return; }
      if (!f) { o.steer(dt, o.pose.x + a.out * -200, o.pose.y - 30, 1.2, 1); return; }
      const head = o.point(-0.03, 0.46), gap = Math.hypot(head.x - f.x, head.y - f.y);
      o.steer(dt, f.x, f.y, full ? 1.3 : 2.4, 3.6);
      if (full) return;
      if (gap < 60) a.jaw = Math.max(a.jaw, 0.25);
      if (gap < o.size() * 0.15 || Math.hypot(o.pose.x - f.x, o.pose.y - f.y) < o.size() * 0.32) {
        S.fish.splice(S.fish.indexOf(f), 1); a.stunned.shift(); take(a, o, 'herring', a.stunned.length ? 1 : 2.4, { size: f.size, from: { x: f.x, y: f.y } });
        if (++a.eaten === 1) o.met({ caught: 'herring' });
      }
    },
    end(a, o) { o.fx.setSchool(null); drop(a, o); }
  },

  // A harbour seal. Some Norwegian families hunt them, close to the shore, with long dives and sudden turns
  // (Jourdain et al. 2017). Here it comes along the bottom edge, she dives out of sight and comes at it from below. In that study 19 of 23 recorded hunts
  // succeeded, so most of hers do too. Nothing gory: the seal is simply gone in a swirl of bubbles.
  sealhunt: {
    dur: 32,
    begin(a, o) {
      setUp(a, o); a.offscreen = true;
      const d = o.pose.x > o.W() / 2 ? 1 : -1;
      a.wins = a.wins === undefined ? Math.random() < 19 / 23 : a.wins;
      a.fish = { kind: 'seal', x: d > 0 ? -70 : o.W() + 70, y: o.H() - 105, dir: d, t: 0 };
      a.phase = 'see'; a.t0 = 0; a.mark = o.W() * (d > 0 ? 0.55 : 0.45);
      o.fx.setFish(a.fish);
    },
    step(a, o, t) {
      const f = a.fish, dt = a.dt, since = t - a.t0, go = (p) => { a.phase = p; a.t0 = t; };
      const top = o.H() - 105;
      f.t = t * (a.phase === 'chase' ? 1.1 : 0.55);
      if (a.phase === 'see') {                                // she goes quiet: seals listen
        f.x += f.dir * 85 * dt; f.y = top + Math.sin(t * 1.6) * 12;
        o.pose.heading = f.x > o.pose.x ? 0 : Math.PI; o.pose.speed *= 0.94; a.swim = 0.25; a.nod = -0.12;
        if (since > 1.8) go('dive');
      } else if (a.phase === 'dive') {
        f.x += f.dir * 70 * dt; f.y = top + Math.sin(t * 1.6) * 12;
        o.pose.y += 230 * smooth(since / 1.2) * dt; o.pose.x += Math.sign(a.mark - o.pose.x) * 60 * dt; o.pose.speed = 55; a.pitch = -1.1 * smooth(since / 0.8); a.swing = 1.3;
        if (o.pose.y > o.H() + o.size() * 0.8) go('below');
      } else if (a.phase === 'below') {                       // a long dive
        f.x += f.dir * 60 * dt; f.y = top + Math.sin(t * 1.6) * 12;
        o.pose.speed = 5; o.pose.x = Math.min(o.W() - 180, Math.max(180, f.x - f.dir * 150)); a.pitch = 1;
        if (since > 1.7) go('chase');
      } else if (a.phase === 'chase') {
        if (since < 0.9) { o.pose.y -= 330 * dt; o.pose.speed = 60; a.pitch = 0.9 * (1 - smooth(since / 0.9)); o.pose.heading = f.dir > 0 ? 0 : Math.PI; } else o.steer(dt, f.x, f.y, 4.2, 3.6);
        a.swing = 1.4;
        // sudden turns, never where she expects
        if (t > (a.turnAt || 0)) { a.turnAt = t + 0.9 + Math.random() * 0.8; a.vy = (Math.random() - 0.65) * 230; if (Math.random() < 0.35 && f.x > 260 && f.x < o.W() - 260) f.dir = -f.dir; }
        if (f.x > o.W() - 120) f.dir = -1; if (f.x < 120) f.dir = 1;
        const slow = a.wins ? Math.max(0.45, 1 - since / 11) : 1;
        f.x += f.dir * 215 * slow * dt; f.y = Math.min(top + 20, Math.max(o.H() * 0.4, f.y + a.vy * slow * dt));
        const gap = Math.hypot(o.pose.x - f.x, o.pose.y - f.y);
        if (a.wins && since > 2.5 && gap < o.size() * 0.55) { o.fx.setFish(null); o.fx.thud(f.x, f.y, 70); o.met({ caught: 'seal' }); go('won'); } else if (since > (a.wins ? 14 : 7)) go('lost');
      } else if (a.phase === 'lost') {                        // off to the rocks
        f.x += f.dir * 330 * dt; f.y += (top + 30 - f.y) * dt;
        o.pose.speed *= 0.95; a.nod = -0.15 * hold(since, 2.6, 0.6); a.tilt = 0.35 * f.dir * hold(since, 2.6, 0.6);
        if (since > 2.6 && (f.x < -80 || f.x > o.W() + 80)) a.done = true;
      } else { o.pose.speed *= 0.95; if (since > 1.8) a.done = true; }
    },
    end(a, o) { o.fx.setFish(null); if (o.pose.y > o.H() - 60) o.pose.y = o.H() - 100; }
  },

  // mackerel, salmon or a lumpfish on its own: in from the edge of the screen, and it knows she is after it
  visit: {
    dur: 38,
    begin(a, o) {
      setUp(a, o);
      const left = o.pose.x > o.W() / 2;                    // from the far side, so you see her cross to it
      a.fish = { kind: a.kind, x: left ? -30 : o.W() + 30, y: Math.min(lowest(o) - 40, Math.max(150, o.H() * (0.25 + Math.random() * 0.5))), dir: left ? 1 : -1, t: 0 };
      a.y1 = a.fish.y;
      a.pace = { lumpfish: 0.35, salmon: 1.35 }[a.kind] || 1.1;       // a lumpfish hardly swims; a salmon does
      o.fx.setFish(a.fish);
    },
    step(a, o, t) {
      const f = a.fish;
      if (a.eaten !== undefined) {
        carryOn(a, o, t);
        return;
      }
      f.t = t;
      if (a.gone) {                                        // it got away
        f.x += f.dir * 190 * a.dt;
        a.nod = -0.2 * Math.sin(Math.min(1, (t - a.gone) / 1.2) * Math.PI);
        o.pose.speed *= 0.96;
        if (f.x < -40 || f.x > o.W() + 40) a.done = true;
        return;
      }
      const head = o.point(-0.03, 0.46);
      const gap = Math.hypot(head.x - f.x, head.y - f.y), near = gap < 230;
      const tired = Math.max(0.35, 1 - t / 30);              // so she nearly always wins in the end
      f.x += f.dir * (f.x < 60 || f.x > o.W() - 60 ? 80 : (near ? 95 : 55) * a.pace) * tired * a.dt;
      f.y = a.y1 + Math.sin(t * 1.7) * 34 + (near ? Math.sin(t * 6) * 7 : 0);
      if (f.x > o.W() - 90 && f.dir > 0) f.dir = -1;
      if (f.x < 90 && f.dir < 0) f.dir = 1;
      if (t < 1.1) { a.nod = (f.y < o.pose.y ? 0.18 : -0.18); a.swim = 0.4; o.pose.speed *= 0.95; return; }       // she has seen it
      o.steer(a.dt, f.x, f.y, near ? 3.4 : 2.5, 2.4);
      a.swing = 1.2;
      a.jaw = near && gap < 110 ? 0.3 : 0;
      if (t > 1.5 && f.x > 0 && f.x < o.W() && (gap < o.size() * 0.16 || Math.hypot(o.pose.x - f.x, o.pose.y - f.y) < o.size() * 0.34)) {
        a.eaten = t;
        o.fx.setFish(null); take(a, o, a.kind, 3.4, { from: { x: f.x, y: f.y } });
        o.met({ caught: a.kind });
      } else if (t > 27) a.gone = t;
    },
    end(a, o) { o.fx.setFish(null); drop(a, o); }
  },

  // a window opened right by her: a start, a dash out of its way, and a look back
  startle: {
    dur: 3.4,
    begin(a, o) { setUp(a, o); a.dir = a.to.x >= o.pose.x ? 1 : -1; },
    step(a, o, t) {
      if (t < 0.22) { a.nod = 0.35; a.jaw = 0.25; a.swim = 0; o.pose.speed = 4; return; }
      if (t < 2) {
        o.pose.speed = Math.max(o.pose.speed, 170 * (1 - (t - 0.22) / 2.2));
        const d = o.steer(a.dt, a.to.x, a.to.y, 4.5, 5);
        a.swing = 1.5;
        if (d < 40) o.pose.speed *= 0.9;
        return;
      }
      if (once(a, t, 2)) a.back = a.from.x >= o.pose.x ? 1 : -1;
      o.pose.heading = a.back > 0 ? 0 : Math.PI;
      o.pose.speed *= 0.93;
      a.tilt = 0.4 * a.back; a.swim = 0.35;
    }
  },
  // one opened further off: she stops and looks that way
  look: {
    dur: 3,
    rest: true,
    begin(a, o) { a.side = a.from.x >= o.pose.x ? 1 : -1; a.up = Math.max(-0.25, Math.min(0.25, (o.pose.y - a.from.y) / 900)); },
    step(a, o, t) {
      const k = hold(t, 3, 0.6);
      o.pose.heading = a.side > 0 ? 0 : Math.PI;
      o.pose.speed *= 0.94;
      a.swim = 1 - 0.7 * k; a.nod = a.up * k; a.tilt = 0.4 * a.side * k;
    }
  },
  // your pointer creeps along like prey: she freezes, steals closer, gathers herself, and darts. She always stops
  // short of it, so she never lies between you and what you are about to click.
  hunt: {
    dur: 16,
    begin(a, o) { a.phase = 'freeze'; a.t0 = 0; a.gapWas = 0; o.follow(true); },
    step(a, o, t) {
      const p = o.pointer();
      if (!p) { if (t > 1.5) a.done = true; return; }
      const go = (phase) => { a.phase = phase; a.t0 = t; };
      const since = t - a.t0, dx = p.x - o.pose.x, dy = p.y - o.pose.y, far = Math.hypot(dx, dy), short = o.size() / 2 + 46;
      const v = a.p ? Math.hypot(p.x - a.p.x, p.y - a.p.y) / Math.max(0.001, a.dt) : 0;
      a.quick = (a.quick || 0) * 0.85 + v * 0.15; a.p = { x: p.x, y: p.y };
      if (a.quick > 900 && a.phase !== 'dart' && a.phase !== 'proud') { a.done = true; return; }      // off you go: not prey after all
      if (far < short * 0.7 && a.phase !== 'dart') { a.done = true; return; }                        // you came to her: the game is over
      // your pointer comes to her: she gives way, so there is always room to click
      if (far < short) { const k = Math.min(260, (short - far) * 9) * a.dt / Math.max(1, far); o.pose.x -= dx * k; o.pose.y -= dy * k; }
      const face = () => { if (Math.abs(dx) > 40) o.pose.heading = dx > 0 ? 0 : Math.PI; };
      if (a.phase === 'freeze') {
        face(); o.pose.speed *= 0.9; a.swim = 0.1; a.nod = Math.max(-0.25, Math.min(0.25, -dy / 400));
        if (since > 1) go('creep');
      } else if (a.phase === 'creep') {
        if (far > short + 90) o.steer(a.dt, p.x, p.y, 0.75, 1.6); else { face(); o.pose.speed *= 0.93; }
        a.swing = 0.35; a.swim = 0.5; a.nod = -0.1;
        if (since > 5.5 || (since > 1.2 && far <= short + 90)) go('crouch');
      } else if (a.phase === 'crouch') {
        face(); o.pose.speed *= 0.85; a.swim = 0.15;
        a.arch = -0.09; a.tail = Math.sin(since * 16) * 0.12;
        if (since > 0.9) { a.aim = { x: p.x, y: p.y }; go('dart'); }
      } else if (a.phase === 'dart') {
        const left = Math.hypot(a.aim.x - o.pose.x, a.aim.y - o.pose.y);
        if (left > short) { o.pose.speed = Math.max(o.pose.speed, Math.min(330, (left - short) * 4 + 40)); o.steer(a.dt, a.aim.x, a.aim.y, 5, 4); a.swing = 1.6; }
        a.jaw = left < short + 80 ? 0.35 : 0;
        if (left <= short || since > 1.6) { o.pose.speed = Math.min(o.pose.speed, 20); go('proud'); }
      } else {
        o.pose.speed *= 0.9;
        a.jaw = since < 0.5 ? Math.abs(Math.sin(since * 14)) * 0.35 : 0;
        a.tilt = 0.45 * Math.sin(Math.min(1, since / 1.8) * Math.PI);
        a.nod = 0.15 * Math.sin(Math.min(1, since / 1.8) * Math.PI);
        if (since > 1.9) a.done = true;
      }
    },
    end(a, o) { o.follow(false); }
  },

  nap: {
    dur: 40,
    rest: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 4;
      o.pose.x += a.dir * 4 * a.dt;
      o.pose.y = a.y0 + Math.sin(t * 0.5) * 12;
      a.swing = 0.18;
      a.pitch = -0.05;
      if (t % 2.2 < a.dt) { const head = o.point(0.14, 0.34); o.fx.snore(head.x, head.y); }
    }
  },

  // ------------------------------------------------ swimming
  sprint: {
    dur: 4,
    begin(a, o) { setUp(a, o); },
    step(a, o) {
      a.swing = 1.7;
      o.steer(a.dt, a.dir > 0 ? o.W() * 2 : -o.W(), a.y0, 3.6, 2);
    }
  },
  glide: {
    dur: 5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      a.swim = 1 - hold(t, 5);
      a.pitch = -0.06;
      o.pose.speed = 50 * (1 - t / 7);
      o.pose.x += a.dir * o.pose.speed * a.dt;
    }
  },
  figure8: {
    dur: 12,
    begin(a, o) { setUp(a, o); a.cx = o.W() * 0.5; a.cy = o.H() * 0.5; },
    step(a, o, t) {
      const q = (t / 11) * TAU, k = smooth(t / 2);
      const x = lerp(a.x0, a.cx + a.dir * Math.sin(q) * o.W() * 0.3, k);
      const y = lerp(a.y0, a.cy + Math.sin(q * 2) * o.H() * 0.17, k);
      o.pose.heading = Math.atan2(y - o.pose.y, x - o.pose.x);
      o.pose.speed = 70;
      o.pose.x = x;
      o.pose.y = y;
    }
  },
  dive: {
    dur: 4.5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 4.5, 1.2);
      a.pitch = -0.9 * k;
      a.depth = 0.85;
      o.pose.y = lerp(a.y0, lowest(o), smooth(t / 3.5));
      o.pose.x += a.dir * 35 * a.dt;
      o.pose.speed = 60;
    }
  },
  ascend: {
    dur: 4.5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      a.pitch = 0.9 * hold(t, 4.5, 1.2);
      o.pose.y = lerp(a.y0, o.halfH() + 60, smooth(t / 3.8));
      o.pose.x += a.dir * 35 * a.dt;
      o.pose.speed = 60;
    }
  },

  // ------------------------------------------------ tricks
  backflip: { dur: 2.8, begin(a, o) { setUp(a, o); }, step(a, o, t) { flip(a, o, t, 1); } },
  frontflip: { dur: 2.8, begin(a, o) { setUp(a, o); }, step(a, o, t) { flip(a, o, t, -1); } },
  doubleroll: {
    dur: 4,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.state.spin = -smooth(t / 3.8) * TAU * 2;
      o.pose.x += a.dir * 45 * a.dt;
      o.pose.speed = 50;
    }
  },
  corkscrew: {
    dur: 5,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const q = smooth(t / 5) * TAU * 3;
      o.state.spin = -q;
      o.pose.x += a.dir * 85 * a.dt;
      o.pose.y = a.y0 + Math.sin(q) * 40 * hold(t, 5);
      o.pose.speed = 70;
    }
  },
  dance: {
    dur: 8,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 8), beat = t * 3.4;
      o.pose.speed = 8;
      o.pose.y = a.y0 - Math.sin(beat) ** 2 * 28 * k;
      o.pose.x = a.x0 + Math.sin(beat / 2) * 50 * k;
      a.yaw = turned(a, 0.28 + Math.sin(beat / 4) * 0.2);
      a.pitch = Math.sin(beat) * 0.18 * k;
      a.tilt = Math.sin(beat) * 0.4 * k;
      a.tail = Math.sin(beat * 2) * 0.4 * k;
      o.state.spin = Math.sin(beat / 2) * 0.25 * k;
    }
  },

  // ------------------------------------------------ expressions
  greet: {
    dur: 3.6,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 3;
      a.yaw = turned(a, 0.12);
      a.nod = t > 1 && t < 3 ? -(Math.sin((t - 1) * Math.PI) ** 2) * 0.4 : 0;
    }
  },
  happy: {
    dur: 4,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 4, 0.5);
      o.pose.speed = 10;
      o.pose.y = a.y0 - Math.sin(t * 5) ** 2 * 24 * k;
      a.yaw = turned(a, 0.25);
      a.tail = Math.sin(t * 11) * 0.45 * k;
      a.nod = 0.15 * k;
      o.state.spin = Math.sin(t * 9) * 0.2 * k;
    }
  },
  shy: {
    dur: 6,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const peek = t > 2.6 && t < 4;
      o.pose.speed = 3;
      a.yaw = turned(a, peek ? 0.4 : 0.82);
      a.nod = peek ? 0 : -0.3;
      a.tilt = peek ? 0.4 : 0;
    }
  },
  yawn: {
    dur: 4.5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 4.5, 1.6);
      o.pose.speed = 3;
      a.yaw = turned(a, 0.32);
      a.jaw = 0.4 * k;
      a.nod = 0.3 * k;
      a.tail = -0.3 * k;
    }
  },
  proud: {
    dur: 4.5,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 4.5);
      o.pose.speed = 3;
      a.pitch = 0.4 * k;
      a.nod = 0.28 * k;
      a.swim = 1 - 0.7 * k;
    }
  },
  sulk: {
    dur: 6,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 6);
      o.pose.speed = 3;
      o.pose.y = a.y0 + 30 * k;
      a.yaw = turned(a, 0.85);
      a.nod = -0.35 * k;
      a.tail = -0.2 * k;
      a.swim = 1 - 0.7 * k;
    }
  },

  // ------------------------------------------------ resting
  float: {
    dur: 20,
    rest: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 2;
      o.pose.y = a.y0 + Math.sin(t * 0.8) * 9;
      a.pitch = Math.sin(t * 0.5) * 0.05;
      a.swim = 0.25;
    }
  },
  stretch: {
    dur: 5,
    rest: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const first = t < 2.5 ? Math.sin((t / 2.5) * Math.PI) : 0;
      const second = t >= 2.5 ? Math.sin(((t - 2.5) / 2.5) * Math.PI) : 0;
      o.pose.speed = 2;
      a.swim = 0.1;
      a.tail = first * 0.5 - second * 0.45;
      a.nod = first * 0.3 - second * 0.2;
    }
  },
  wake: {
    dur: 7,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = t > 5.5 ? 30 : 2;
      a.swim = smooth((t - 4) / 2);
      a.nod = t < 1.5 ? -0.25 * (1 - smooth(t / 1.5)) : 0;
      const yawning = t > 1.2 && t < 4 ? Math.sin(((t - 1.2) / 2.8) * Math.PI) : 0;
      a.jaw = yawning * 0.4;
      a.tail = t > 3.6 && t < 5.4 ? Math.sin(((t - 3.6) / 1.8) * Math.PI) * 0.5 : 0;
    }
  }
};

// a full somersault, rising a little on the way round
function flip(a, o, t, way) {
  const p = smooth(t / 2.6);
  a.flip = way * p * TAU;
  o.pose.y = a.y0 - Math.sin(p * Math.PI) * o.H() * 0.12;
  o.pose.x += a.dir * 40 * a.dt;
  o.pose.speed = 40;
}

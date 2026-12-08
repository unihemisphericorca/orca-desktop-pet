// Things real orcas do. Each action runs for `dur` seconds; step() moves her and may set
// overrides on `a`: pitch (nose up is positive), swing (tail beat), swim (0 stops the body
// wave), tail and nod (only the tail or head bends), arch (bows the back), tilt, yaw (turn to face),
// flip, jaw.
// Her mouth stays shut unless an action sets jaw (only the fish bite does).
// The app passes in `o`, its view of the orca (see app.js).

const smooth = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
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

export const ACTIONS = {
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
        o.pose.y = a.base - Math.sin(p * Math.PI) * (a.base - a.apex);
        o.pose.x += a.dir * 120 * a.dt;
        a.pitch = Math.cos(p * Math.PI) * 1.15;
        // over onto her back for the top of the leap, then on round to land on her side
        o.state.spin = Math.PI * smooth((p - 0.08) / 0.4) - (Math.PI - 1.5) * smooth((p - 0.68) / 0.32);
        // the whole body bows like a bridge, whichever way up she is; the tail goes quiet
        a.arch = 0.2 * Math.sin(p * Math.PI) * Math.cos(o.state.spin);
        a.swim = 1 - 0.75 * Math.sin(p * Math.PI);
      } else {                                         // splashdown
        a.pitch = 0;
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
      o.pose.x = a.x0 + a.dir * room * (t / 6);
      const cycle = t / 1.5, p = cycle % 1;
      const height = Math.min(o.H() * 0.2, 190);
      o.pose.y = lerp(a.y0, a.base, smooth(t / 0.5)) - Math.sin(p * Math.PI) * height;
      a.pitch = Math.cos(p * Math.PI) * 0.65;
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
    dur: 14,
    begin(a, o) {
      setUp(a, o);
      a.fish = { x: o.pose.x + a.dir * o.W() * 0.3, y: o.H() * (0.3 + Math.random() * 0.4), dir: a.dir, t: 0 };
      a.fish.x = Math.max(60, Math.min(o.W() - 60, a.fish.x));
      o.fx.setFish(a.fish);
    },
    step(a, o, t) {
      const f = a.fish;
      if (a.eaten !== undefined) {                     // chew, then done
        a.jaw = t - a.eaten < 0.9 ? Math.abs(Math.sin((t - a.eaten) * 10)) * 0.35 : 0;
        o.pose.speed *= 0.95;
        if (t - a.eaten > 1.4) a.done = true;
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
        o.fx.setFish(null);
      }
    },
    end(a, o) { o.fx.setFish(null); }
  },

  // orcas sleep with half the brain at a time, drifting slowly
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
      o.pose.y = a.y0 - Math.abs(Math.sin(beat)) * 28 * k;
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
      a.nod = t > 1 && t < 3 ? -Math.abs(Math.sin((t - 1) * Math.PI)) * 0.4 : 0;
    }
  },
  happy: {
    dur: 4,
    spins: true,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      const k = hold(t, 4, 0.5);
      o.pose.speed = 10;
      o.pose.y = a.y0 - Math.abs(Math.sin(t * 5)) * 24 * k;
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

// Things real orcas do. Each action runs for `dur` seconds; step() moves her and may set
// overrides on `a`: pitch (nose up is positive), swing (tail strength), bend, jaw.
// Her mouth stays shut unless an action sets jaw (only the fish bite does).
// The app passes in `o`, its view of the orca (see app.js).

const smooth = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
const lerp = (a, b, k) => a + (b - a) * k;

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
  // come up for air: the blow is a tall misty spout from the top of her head
  breathe: {
    dur: 5,
    begin(a, o) { setUp(a, o); a.top = Math.max(o.halfH() + 60, a.y0 - o.H() * 0.25); },
    step(a, o, t) {
      const up = smooth(t / 2);
      o.pose.y = lerp(a.y0, a.top, up) + (t > 3.4 ? smooth((t - 3.4) / 1.6) * 60 : 0);
      o.pose.x += a.dir * 18 * a.dt;
      o.pose.speed = 20;
      a.pitch = t < 1.8 ? 0.35 : t > 3.4 ? -0.3 : 0;
      const hole = o.point(0.11, 0.27);
      if (t > 2.1 && t < 2.7) o.fx.spray(hole.x, hole.y, 5, 230, 0.22);
      if (once(a, t, 2.1)) o.fx.ripple(hole.x, hole.y + 6, o.size() * 0.4);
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
      if (t > 0.8 && t < 5.5 && once(a, t, Math.floor(t * 2) / 2)) {
        const mid = o.point(0, 0);
        o.fx.ripple(mid.x, mid.y + o.size() * 0.1, o.size() * 0.45);
      }
    }
  },

  // dive, then leap clear and crash back down on her side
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
        o.state.spin = smooth((p - 0.3) / 0.6) * 1.5;
        if (once(a, t, 1.45)) { o.fx.spray(o.pose.x, a.base, 45, 300, 0.9); o.fx.ripple(o.pose.x, a.base, o.size()); }
      } else {                                         // splashdown
        a.pitch = 0;
        o.state.spin = 1.5 * (1 - smooth((t - 4) / 1.1));
        if (once(a, t, 3.8)) {
          o.fx.spray(o.pose.x, a.base, 120, 420, 1.2);
          o.fx.ripple(o.pose.x, a.base, o.size() * 1.5);
          o.fx.bubbles(o.pose.x, a.base, 24, o.size() * 0.35);
        }
      }
      o.pose.speed = 55;
    }
  },

  // travelling in low leaps, the fast way orcas cover distance
  porpoise: {
    dur: 6,
    begin(a, o) { setUp(a, o); a.base = Math.min(lowest(o), Math.max(a.y0, o.H() * 0.45)); a.hop = -1; },
    step(a, o, t) {
      const room = a.dir > 0 ? o.W() - o.halfLen() - a.x0 : a.x0 - o.halfLen();
      o.pose.x = a.x0 + a.dir * room * (t / 6);
      const cycle = t / 1.5, p = cycle % 1;
      const height = Math.min(o.H() * 0.2, 190);
      o.pose.y = lerp(a.y0, a.base, smooth(t / 0.5)) - Math.sin(p * Math.PI) * height;
      a.pitch = Math.cos(p * Math.PI) * 0.65;
      a.swing = 1.4;
      o.pose.speed = 80;
      if (Math.floor(cycle) !== a.hop) {
        a.hop = Math.floor(cycle);
        o.fx.spray(o.pose.x, a.base, 26, 220, 0.8);
        o.fx.ripple(o.pose.x, a.base, o.size() * 0.6);
      }
    }
  },

  // lobtailing: head down, flukes up, and smack the water
  tailslap: {
    dur: 5.6,
    begin(a, o) { setUp(a, o); a.hits = 0; },
    step(a, o, t) {
      const k = smooth(t / 1) * (1 - smooth((t - 4.6) / 1));
      const beat = Math.sin((t - 1) * 5.2);
      a.pitch = (-0.65 + (t > 1 && t < 4.6 ? beat * 0.22 : 0)) * k;
      a.bend = t > 1 && t < 4.6 ? -beat * 3.2 : 0;
      a.swing = 0.3;
      o.pose.speed = 5;
      if (t > 1 && t < 4.6) {
        const n = Math.floor(((t - 1) * 5.2 + Math.PI / 2) / (Math.PI * 2));
        if (n > a.hits) {
          a.hits = n;
          const tail = o.point(0, -0.46);
          o.fx.spray(tail.x, tail.y, 40, 280, 1.0);
          o.fx.ripple(tail.x, tail.y + 8, o.size() * 0.7);
        }
      }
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

  bubblering: {
    dur: 4.2,
    begin(a, o) { setUp(a, o); },
    step(a, o, t) {
      o.pose.speed = 5;
      a.pitch = 0.25 * smooth(t) * (1 - smooth((t - 3) / 1));
      const head = o.point(0.03, 0.52);
      if (once(a, t, 1.2)) { o.fx.bubbleRing(head.x, head.y - 8, o.size()); o.fx.bubbles(head.x, head.y, 8); }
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
        o.fx.bubbles(head.x, head.y, 14);
      }
    },
    end(a, o) { o.fx.setFish(null); }
  },

  // orcas sleep with half the brain at a time, drifting slowly and still breathing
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
      if (t % 11 > 8 && t % 11 < 8.35) { const hole = o.point(0.11, 0.27); o.fx.spray(hole.x, hole.y, 3, 150, 0.2); }
    }
  }
};

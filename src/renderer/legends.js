// Her legendary moves: rare, strange, and every one of them seen and recorded in wild orcas. Sources: docs/REAL-ORCAS.md.
import { take, hold, drop } from './meal.js';
import './scenes.js';

const { ribbon, float, curve, pebble, floe, rnd, STONE } = globalThis.OrcaScenes;      // the same kelp, stones and ice as in her book
const KELP = ['#3a3c12', '#85792a', '#d3b552'];
// drawn once at the screen's sharpness, then only moved
const still = (w, h, ratio, draw) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * ratio); c.height = Math.ceil(h * ratio); const g = c.getContext('2d'); g.scale(ratio, ratio); draw(g); return c; };

const smooth = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
const mix = (a, b, k) => a + (b - a) * k;
const begin = (a, o) => { a.dir = o.pose.x < o.W() / 2 ? 1 : -1; a.phase = ''; a.t0 = 0; };
const phase = (a, t, name) => { a.phase = name; a.t0 = t; };
// where something lying on her head goes, and how it is tipped
const onHead = (o, up = 0.115) => { const p = o.point(up, 0.35), b = o.point(up, 0.27), f = o.point(up, 0.43), dx = f.x - b.x, dy = f.y - b.y; return { x: p.x, y: p.y, a: Math.atan2(dy, dx), wide: Math.min(1, Math.hypot(dx, dy) / (0.15 * o.size())) }; };
const mouth = (o) => o.point(-0.03, 0.47);

export const LEGENDS = {
  // Salmon hat. Southern Resident orcas, Pacific Northwest, 1987 and again in 2024: a dead salmon worn on the head
  salmonhat: {
    dur: 40, legend: true,
    begin(a, o) {
      begin(a, o); phase(a, 0, 'chase');
      const left = o.pose.x > o.W() / 2;
      a.f = { x: left ? -60 : o.W() + 60, y: Math.min(o.H() - 220, Math.max(230, o.pose.y)), dir: left ? 1 : -1, a: 0, wide: 1, beat: 0 };
      o.fx.setProp((g, ratio, Prey) => { const f = a.f; if (!f) return; g.translate(f.x, f.y); g.rotate(f.a); g.scale(f.dir * Math.max(0.3, f.wide), 1); Prey.draw(g, 'salmon', f.beat, ratio); });
    },
    step(a, o, t) {
      const f = a.f, dt = a.dt, since = t - a.t0;
      if (a.phase === 'chase') {
        f.x += f.dir * (f.x < 60 || f.x > o.W() - 60 ? 95 : 48 * Math.max(0.3, 1 - t / 14)) * dt; f.y += Math.sin(t * 1.6) * 14 * dt; f.beat = t * 1.4;
        if (f.x > o.W() - 90) f.dir = -1; else if (f.x < 90 && t > 4) f.dir = 1;
        if (t < 1) { a.swim = 0.4; o.pose.speed *= 0.97; return; }
        const m = mouth(o), gap = Math.hypot(m.x - f.x, m.y - f.y);
        o.steer(dt, f.x, f.y, 2.4, 2.4); a.jaw = gap < 110 ? 0.3 : 0;
        if (gap < o.size() * 0.17 || Math.hypot(o.pose.x - f.x, o.pose.y - f.y) < o.size() * 0.33 || since > 15) { a.from = { x: f.x, y: f.y, a: f.a }; phase(a, t, 'toss'); }
      } else if (a.phase === 'toss') {                       // up it goes, once round, and down on her head
        const k = Math.min(1, since / 1.15), h = onHead(o), face = Math.cos(o.pose.heading) >= 0 ? 1 : -1;
        o.pose.speed *= 0.97; a.nod = 0.35 * Math.sin(Math.PI * Math.min(1, k * 1.5)); a.jaw = 0.3 * (1 - k);
        f.x = mix(a.from.x, h.x, smooth(k)); f.y = mix(a.from.y, h.y, k) - Math.sin(Math.PI * k) * 95; f.a = mix(a.from.a, 0, k) + Math.PI * 2 * smooth(k) * -face; f.dir = face; f.beat = 0.25;
        if (k === 1) { a.lag = 0; a.lagV = 0; a.home = { x: o.W() / 2, y: Math.min(o.H() - 260, Math.max(240, o.pose.y)) }; a.turn = Math.atan2((o.pose.y - a.home.y) / 0.45, o.pose.x - a.home.x); phase(a, t, 'wear'); o.met({ legend: 'salmonhat' }); }
      } else if (a.phase === 'wear') {                       // and round she goes, very pleased with it
        a.turn += 0.42 * a.dir * dt;
        o.steer(dt, a.home.x + Math.cos(a.turn + 0.4 * a.dir) * o.W() * 0.24, a.home.y + Math.sin(a.turn + 0.4 * a.dir) * o.H() * 0.13, 1.5, 1.4);
        a.nod = 0.13 + 0.05 * Math.sin(t * 1.3); a.swing = 0.6;
        this.sit(a, o, dt, t);
        if (since > 14) phase(a, t, 'flick');
      } else if (a.phase === 'flick') {                      // hat off, and down it goes
        o.pose.speed *= 0.98; a.nod = since < 0.45 ? -0.25 * smooth(since / 0.45) : 0.3 * Math.max(0, 1 - (since - 0.45) / 0.8);
        if (since < 0.45) { this.sit(a, o, dt, t); a.from = { x: f.x, y: f.y, a: f.a }; return; }
        const k = Math.min(1, (since - 0.45) / 1), m = mouth(o);
        a.jaw = 0.4 * smooth(k * 2);
        f.x = mix(a.from.x, m.x, k); f.y = mix(a.from.y, m.y, k) - Math.sin(Math.PI * k) * 80; f.a = a.from.a + f.dir * Math.PI * 2 * smooth(k);
        if (k === 1) { take(a, o, 'salmon', 1.6, { from: { x: f.x, y: f.y } }); a.f = null; phase(a, t, 'eat'); }
      } else { o.pose.speed *= 0.98; if (a.meal) { hold(a, o); a.t0 = t; } else if (since > 0.6) a.done = true; }
    },
    // it rides on her head and slides about a little as she turns
    sit(a, o, dt, t) {
      const h = onHead(o), f = a.f, face = Math.cos(o.pose.yaw + Math.PI / 2) >= 0 ? 1 : -1;
      const want = h.x - (a.hx === undefined ? h.x : a.hx); a.hx = h.x;
      a.lagV += (-a.lag * 38 - a.lagV * 5 - want * 0.16 / Math.max(dt, 0.01) * dt * 8) * dt; a.lag += a.lagV * dt;
      f.dir = Math.cos(h.a) >= 0 ? 1 : -1; f.a = (f.dir > 0 ? h.a : h.a - Math.PI) + a.lag + Math.sin(t * 2.1) * 0.03; f.x = h.x; f.y = h.y - 3; f.wide = h.wide; f.beat = 0.25;
    },
    end(a, o) { o.fx.setProp(null); drop(a, o); }
  },

  // Kelping. Seen in many places: an orca drapes kelp over herself. In 2025 it was shown that Southern Residents even cut
  // lengths of it and roll them between two whales, to groom each other
  kelp: {
    dur: 26, legend: true, spins: true,
    begin(a, o) {
      begin(a, o); phase(a, 0, 'drift'); a.hang = 0; a.back = 0;
      a.x = o.W() / 2 + (o.pose.x > o.W() / 2 ? -1 : 1) * o.W() * 0.12; a.p = Array.from({ length: 17 }, (_, i) => { const x = a.x + (i - 8) * 15, y = -40 - Math.abs(i - 8) * 6; return { x, y, px: x, py: y }; });
      o.fx.setProp((g) => {
        const p = a.p, n = p.length, line = curve(p.map((q) => [q.x, q.y]), 48); g.globalAlpha = a.fade === undefined ? 1 : a.fade;
        for (let i = 2; i < n - 1; i += 2) {                 // long blades trailing from the stalk, each with its own slow wave
          const q = p[i], s = i % 4 ? 1 : -1, dx = p[i + 1].x - p[i - 1].x, dy = p[i + 1].y - p[i - 1].y, l = Math.hypot(dx, dy) || 1, h = a.hang * 0.8, w = 0.12 * Math.sin(a.now * 1.4 + i);
          // free in the water they stand out from the stalk; on her they lie down along her side
          let c = (dx * 0.8 - dy * s * 0.6) / l * (1 - h) + (a.back * (0.55 + 0.3 * Math.sin(i * 1.7)) + w) * h, d = (dy * 0.8 + dx * s * 0.6) / l * (1 - h) + h; const m = Math.hypot(c, d) || 1; c /= m; d /= m;
          const L = 66 + 20 * Math.sin(i * 2.3), v = 7 * Math.sin(a.now * 1.9 + i * 1.3);
          ribbon(g, curve([[q.x, q.y], [q.x + c * L * 0.34 - d * v * 0.5, q.y + d * L * 0.34 + c * v * 0.5], [q.x + c * L * 0.7 + d * v, q.y + d * L * 0.7 - c * v], [q.x + c * L - d * v, q.y + d * L + c * v]], 14), 13, KELP, { seed: i, ruff: 0.24 });
        }
        ribbon(g, line, 9, KELP, { seed: 2, ruff: 0.16 });
        for (let i = 2; i < n - 1; i += 2) float(g, p[i].x, p[i].y, 2.8, KELP);
        float(g, p[0].x, p[0].y, 7.5, KELP);
      });
    },
    step(a, o, t) {
      const dt = a.dt, since = t - a.t0, p = a.p, held = a.phase === 'wear' || a.phase === 'roll'; a.now = t; a.hang += ((held ? 1 : 0) - a.hang) * Math.min(1, dt * 1.3); a.back += (-Math.cos(o.pose.heading) - a.back) * Math.min(1, dt * 2);
      // a strand in water: each piece keeps its speed, slows down and stays joined to the next
      for (const [i, q] of p.entries()) { const vx = (q.x - q.px) * 0.93, vy = (q.y - q.py) * 0.93; q.px = q.x; q.py = q.y; q.x += vx + Math.sin(t * 0.9 + i * 0.5) * 5 * dt * dt * 30; q.y += vy + (a.phase === 'drift' ? 1 : held ? 10 : 26) * dt * dt * 2.4; }
      if (a.phase === 'drift') for (const q of p) { const v = 105 * smooth((o.H() * 0.42 - p[8].y) / 120) * dt; q.y += v; q.py += v; }
      const pin = held ? [[5, o.point(0.07, 0.2)], [8, o.point(0.085, 0.02)], [11, o.point(0.06, -0.17)]] : [];
      for (let k = 0; k < 7; k++) { for (const [i, q] of pin) { const s = Math.min(1, since * 1.6 + (a.phase === 'roll' ? 1 : 0)); p[i].x += (q.x - p[i].x) * s; p[i].y += (q.y - p[i].y) * s; } for (let i = 1; i < p.length; i++) { const A = p[i - 1], B = p[i], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, c = (d - 15) / d / 2; A.x += dx * c; A.y += dy * c; B.x -= dx * c; B.y -= dy * c; } }
      if (a.phase === 'drift') {
        const c = p[8];
        if (since < 1.6) { a.nod = 0.15; o.pose.speed *= 0.97; a.swim = 0.5; } else { o.steer(dt, c.x, c.y + 34, 2, 2); }
        if (since > 2 && Math.hypot(o.pose.x - c.x, o.pose.y - c.y - 20) < 62 || since > 12) { phase(a, t, 'wear'); o.met({ legend: 'kelp' }); a.goal = { x: o.pose.x > o.W() / 2 ? o.W() * 0.24 : o.W() * 0.76, y: Math.max(230, Math.min(o.H() - 230, o.pose.y - 60)) }; }
      } else if (a.phase === 'wear') { o.steer(dt, a.goal.x, a.goal.y, 1.5, 1.3); a.swing = 0.7; if (since > 6.5) phase(a, t, 'roll'); }
      else if (a.phase === 'roll') {                         // turning over in it, for the feel of it on her skin
        o.steer(dt, a.goal.x, a.goal.y, 0.7, 1); o.state.spin = 0.95 * Math.sin(Math.min(1, since / 4.2) * Math.PI * 2) ; a.swim = 0.7;
        if (since > 4.2) phase(a, t, 'go');
      } else { o.steer(dt, a.goal.x < o.W() / 2 ? o.W() * 0.6 : o.W() * 0.4, a.goal.y + 80, 1.2, 1.3); a.fade = 1 - smooth((since - 1.4) / 1.8); if (since > 3.3) a.done = true; }
    },
    end(a, o) { o.fx.setProp(null); drop(a, o); }
  },

  // Beach rubbing. Northern Resident orcas, Johnstone Strait, British Columbia: they rub themselves along smooth pebbles in the shallows
  rub: {
    dur: 24, legend: true, spins: true, 
    begin(a, o) {
      begin(a, o); phase(a, 0, 'come'); a.offscreen = true; a.show = 0;
      const W = o.W(), H = o.H();
      a.floor = H - 34; let bed = null;                       // small stones behind, big ones in front
      o.fx.setProp((g, ratio) => {
        bed = bed || still(W, 84, ratio, (q) => { const n = rnd(77), list = Array.from({ length: Math.round(W / 5) }, () => { const k = n(); return [n() * W, 40 + k * 40, 6 + k * 15 + n() * 5, k]; }).sort((p, z) => p[1] - z[1]); for (const [x, y, w, k] of list) pebble(q, x, y, w, STONE[Math.floor(n() * STONE.length)], n, { shine: 0.16 + 0.24 * k }); });
        g.globalAlpha = a.show; g.drawImage(bed, 0, H - 84, W, 84);
      });
    },
    step(a, o, t) {
      const dt = a.dt, since = t - a.t0, y = a.floor - o.size() * 0.135;
      a.show = a.phase === 'leave' ? 1 - smooth(since / 2) : smooth(t / 2);
      if (a.phase === 'come') { const x = a.dir > 0 ? o.W() * 0.2 : o.W() * 0.8, d = o.steer(dt, x, y - 40, 2, 2); if (d < 70 || since > 7) { a.x = o.pose.x; a.y = o.pose.y; phase(a, t, 'rub'); o.met({ legend: 'rub' }); } }
      else if (a.phase === 'rub') {                          // sliding along on her side, wriggling, blowing bubbles
        const k = Math.min(1, since / 11), e = smooth(since / 1.5) * smooth((11 - since) / 1.5);
        o.pose.heading = a.dir > 0 ? 0 : Math.PI; o.pose.speed = 32;
        o.pose.x = a.x + a.dir * o.W() * 0.5 * smooth(k); o.pose.y = mix(a.y, y + Math.sin(since * 3.1) * 4, smooth(since / 1.5));
        o.state.spin = e * (1.05 + 0.4 * Math.sin(since * 1.4)) * -a.dir; a.bend = 0; a.swing = 0.5; a.arch = 0.06 * Math.sin(since * 2.2) * e; a.tilt = 0.25 * Math.sin(since * 1.7) * e; a.pitch = 0.04 * Math.sin(since * 2.6) * e;
        if (since > (a.next || 1)) { a.next = since + 0.55; o.fx.puff(o.pose.x - a.dir * 20, a.floor - 12, 3); }
        if (k === 1) phase(a, t, 'leave');
      } else { o.steer(dt, o.W() / 2, o.H() * 0.55, 1.4, 1.5); if (since > 3) a.done = true; }
    },
    end(a, o) { o.fx.setProp(null); drop(a, o); }
  },

  // Wave washing. Pack-ice orcas, Antarctic Peninsula: they look, line up, and rush an ice floe so the wave sweeps the seal off.
  // Real ones do it as a team. This one gets away, as some do
  wave: {
    dur: 26, legend: true,
    begin(a, o) {
      begin(a, o); phase(a, 0, 'look'); const d = o.pose.x > o.W() / 2 ? -1 : 1; a.d = d;      // the floe is on the side she is not
      a.ice = { x: o.W() * (d > 0 ? 0.72 : 0.28), y: Math.min(o.H() - 330, Math.max(260, o.H() * 0.42)), a: 0, v: 0 }; a.seal = { on: true, x: 0, y: 0, dir: d, a: 0 }; a.w = null; a.show = 0; a.now = 0;
      let ice = null;
      o.fx.setProp((g, ratio, Prey) => {
        ice = ice || still(300, 190, ratio, (q) => { q.translate(150, 40); floe(q, 268, rnd(21), undefined, { deep: 0.42 }); });
        const i = a.ice, s = a.seal; g.globalAlpha = a.show;
        const swell = (x) => (a.w ? -a.w.h * Math.exp(-(((x - a.w.x) / 95) ** 2)) : 0) + Math.sin(x / 60 + a.now * 1.4) * 2.5;
        g.save(); g.translate(i.x, i.y + swell(i.x) * 0.8); g.rotate(i.a);
        g.drawImage(ice, -150, -31, 300, 190);
        if (s.on) { g.save(); g.translate(s.x, -30); g.scale(s.dir, 1); Prey.draw(g, 'seal', 0.25, ratio, 104); g.restore(); } g.restore();
        if (!s.on) { g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.scale(s.dir, 1); Prey.draw(g, 'seal', a.now * 1.1, ratio, 104); g.restore(); }
        g.beginPath(); for (let x = i.x - 420; x <= i.x + 420; x += 12) { const y = i.y + 9 + swell(x); x === i.x - 420 ? g.moveTo(x, y) : g.lineTo(x, y); }
        const f = g.createLinearGradient(i.x - 420, 0, i.x + 420, 0); f.addColorStop(0, 'rgba(205,240,250,0)'); f.addColorStop(0.3, 'rgba(205,240,250,.75)'); f.addColorStop(0.7, 'rgba(205,240,250,.75)'); f.addColorStop(1, 'rgba(205,240,250,0)'); g.strokeStyle = f; g.lineWidth = 3; g.stroke();
      });
    },
    step(a, o, t) {
      const dt = a.dt, since = t - a.t0, i = a.ice, s = a.seal; a.now = t; a.show = a.phase === 'end' ? 1 - smooth((since - 1.6) / 1.6) : smooth(t / 1.6);
      i.v += (-i.a * 9 - i.v * 1.5) * dt; i.a += i.v * dt;
      if (a.phase === 'look') {                              // head up first, to see who is on it
        o.pose.heading = a.d > 0 ? 0 : Math.PI; o.pose.speed *= 0.97; const k = smooth(since / 1.4) * smooth((4 - since) / 1.1); a.pitch = 1.05 * k; a.swing = 0.5; a.swim = 1 - 0.5 * k;
        if (since > 4) phase(a, t, 'back');
      } else if (a.phase === 'back') { const x = i.x - a.d * Math.min(o.W() * 0.5, 620), d = o.steer(dt, Math.max(150, Math.min(o.W() - 150, x)), i.y + 105, 2, 2.4); if (d < 80 || since > 6) phase(a, t, 'rush'); }
      else if (a.phase === 'rush') {                         // low and fast, the wave building ahead of her, and under
        o.steer(dt, i.x + a.d * 420, i.y + 125, 5, 3); a.swing = 1.5;
        if (since > 0.7) a.w = { x: o.pose.x + a.d * 120, h: 46 * smooth((since - 0.7) / 1.3) };
        if (a.w && (a.w.x - i.x) * a.d > -70) { a.w.free = a.w.x; i.v += a.d * 1.9; phase(a, t, 'wash'); o.met({ legend: 'wave' }); o.fx.puff(i.x, i.y + 20, 14); }
        else if (since > 7) phase(a, t, 'end');
      } else if (a.phase === 'wash') {
        o.steer(dt, i.x + a.d * 330, i.y + 170, 2.4, 2); a.w.x += a.d * 330 * dt; a.w.h *= 1 - 0.75 * dt;
        if (s.on) { s.x += a.d * 190 * smooth(since / 0.6) * dt; if (Math.abs(s.x) > 135) { s.on = false; s.x = i.x + s.x; s.y = i.y - 14; s.vy = -30; o.fx.puff(s.x, i.y + 24, 10); } }
        else { s.vy = Math.min(130, s.vy + 260 * dt) * (s.y > i.y + 70 ? 0.9 : 1); s.y += s.vy * dt; s.x += a.d * 210 * dt; s.a = a.d * Math.max(-0.2, Math.min(0.6, s.vy / 190)); }
        if (since > 3.2) phase(a, t, 'end');
      } else { a.w = a.w && a.w.h > 1 ? { ...a.w, x: a.w.x + a.d * 300 * dt, h: a.w.h * (1 - dt) } : null; if (!s.on) { s.x += a.d * 260 * dt; s.a *= 1 - dt; } o.pose.speed *= 0.985; a.nod = -0.12 * Math.sin(Math.min(1, since / 2) * Math.PI); if (since > 3.4) a.done = true; }
    },
    end(a, o) { o.fx.setProp(null); drop(a, o); }
  },

  // A gift. Recorded 34 times between 2004 and 2024, Norway among the places: a wild orca puts her catch down in front of a person and waits
  gift: {
    dur: 26, legend: true, rest: true,
    begin(a, o) {
      begin(a, o); phase(a, 0, 'bring'); a.goal = { x: o.W() / 2, y: Math.min(o.H() - 240, o.H() * 0.56) }; a.f = null; take(a, o, 'herring', Infinity, { size: 1.5 });
      o.fx.setProp((g, ratio, Prey) => { const f = a.f; if (!f) return; g.globalAlpha = f.show; g.translate(f.x, f.y); g.rotate(f.a); g.scale(f.dir, 1); Prey.draw(g, 'herring', 0.25, ratio, Prey.size('herring') * 1.5); });
    },
    step(a, o, t) {
      const f = a.f, dt = a.dt, since = t - a.t0, m = mouth(o);
      if (a.phase === 'bring') {
        const d = o.steer(dt, a.goal.x, a.goal.y, 1.6, 1.8); hold(a, o);
        if (d < 46 || since > 11) {                          // it leaves her mouth just as it hung there
          const b = a.meal, w = globalThis.OrcaPrey.size('herring') * 1.5 * 0.27, dir = Math.cos(b.tail) > 0 ? -1 : 1, an = dir > 0 ? b.tail - Math.PI : b.tail;
          a.f = { x: b.x + Math.cos(b.tail) * w, y: b.y + Math.sin(b.tail) * w, a: Math.atan2(Math.sin(an), Math.cos(an)), dir, show: 1 }; a.a = a.f.a; a.y = a.f.y; drop(a, o); phase(a, t, 'offer');
        }
      } else if (a.phase === 'offer') {                      // lets go, backs off a little, and looks at you
        f.y = a.y + 46 * smooth(since / 2.4) + Math.sin(t * 1.2) * 3; f.a = mix(a.a, 0.1 * Math.sin(t * 0.9), smooth(since / 2));
        o.pose.speed *= 0.95; o.pose.x -= f.dir * 30 * smooth(since / 0.8) * smooth((2.4 - since) / 0.8) * dt;
        a.yaw = f.dir * -0.42; a.tilt = 0.42 * Math.sin(Math.max(0, since - 1) * 0.9); a.swim = 0.4; a.jaw = 0;
        if (since > 1 && !a.told) { a.told = true; o.met({ legend: 'gift' }); }
        if (since > 8.5) phase(a, t, 'back');
      } else if (a.phase === 'back') { const g = Math.hypot(m.x - f.x, m.y - f.y); o.steer(dt, f.x, f.y, 1.6, 3); a.jaw = 0.28; f.y += Math.sin(t * 1.2) * 2 * dt; if (g < o.size() * 0.17 || since > 5) { take(a, o, 'herring', 1.8, { size: 1.5, from: { x: f.x, y: f.y } }); a.f = null; phase(a, t, 'eat'); } }
      else { o.steer(dt, o.pose.x + (Math.cos(o.pose.heading) >= 0 ? 200 : -200), o.pose.y, 0.8, 1); if (a.meal) { hold(a, o); a.t0 = t; } else if (since > 0.6) a.done = true; }
    },
    end(a, o) { o.fx.setProp(null); drop(a, o); }
  }
};

// A fish in her mouth. She takes it by the head, so the rest hangs out and trails behind her, swinging as she swims and turns.
// Then it goes down head first, the way whales swallow fish whole.
const PREY = globalThis.OrcaPrey;
const smooth = (v) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// `held`: seconds before she swallows (Infinity: she keeps carrying it). `from`: where the fish was, so it does not jump
export function take(a, o, kind, held = 2.6, { size = 1, from } = {}) {
  const m = o.point(-0.03, 0.46), back = Math.cos(o.pose.heading) >= 0 ? -1 : 1;
  a.meal = { kind, size, full: Math.max(size, { herring: 1.45, mackerel: 1.25 }[kind] || 1), held, t: 0, x: m.x, y: m.y, px: m.x, py: m.y, vx: 0, vy: 0, tail: from && from.tail !== undefined ? from.tail : back > 0 ? 0 : Math.PI, spin: 0, in: 0, side: back > 0 ? -1 : 1, up: back > 0 ? -1 : 1, dx: from ? from.x - m.x : 0, dy: from ? from.y - m.y : 0 };
  o.fx.setMeal(a.meal);
}
// one frame of it; true once it is swallowed. Sets her jaw and the small toss of the head
export function hold(a, o) {
  const b = a.meal, dt = Math.max(a.dt, 0.001);
  if (!b) return true;
  b.t += dt;
  b.size += (b.full - b.size) * (1 - Math.exp(-dt * 3));               // a little bigger once it is hers, so you can see it
  const m = o.point(-0.03, 0.46), k = 1 - Math.exp(-dt * 8);
  b.vx += ((m.x - b.px) / dt - b.vx) * k; b.vy += ((m.y - b.py) / dt - b.vy) * k; b.px = m.x; b.py = m.y;
  const away = Math.exp(-dt * 7); b.dx *= away; b.dy *= away; b.x = m.x + b.dx; b.y = m.y + b.dy;
  const rest = Math.atan2(70 - b.vy * 0.5, -b.vx * 0.32);                       // down by its weight, back by the water
  b.spin += (near(rest - b.tail) * 26 - b.spin * 3.4) * dt; b.tail += b.spin * dt + Math.sin(b.t * 7) * 0.12 * dt;
  if (Math.abs(Math.cos(b.tail)) > 0.3) b.side = Math.cos(b.tail) > 0 ? -1 : 1;
  b.up += (b.side - b.up) * k * 0.8;
  const g = b.t - b.held;
  b.in = smooth(g / 0.85);
  a.jaw = g < 0 ? 0.13 + 0.03 * Math.sin(b.t * 5) : 0.3 * Math.abs(Math.sin(Math.min(1, g / 0.85) * Math.PI * 2)) + 0.06 * (1 - b.in);
  if (g > -0.3) a.nod = 0.22 * Math.sin(Math.PI * Math.min(1, (g + 0.3) / 1.2));
  if (g < 0.95) return false;
  drop(a, o); return true;
}
export function drop(a, o) { a.meal = null; o.fx.setMeal(null); }

export function drawMeal(g, b, ratio) {
  const w = PREY.size(b.kind) * b.size, grip = w * (0.27 - 0.8 * b.in);         // how far in her mouth it is; what is inside is not drawn
  g.save(); g.translate(b.x, b.y); g.rotate(b.tail + Math.PI);
  g.scale(1, b.up);                                                               // its back stays uppermost, rolling over as it swings across
  g.beginPath(); g.rect(-w * 2, -w, w * 2, w * 2); g.clip(); g.translate(-grip, 0);
  PREY.draw(g, b.kind, 0.25 + Math.sin(b.t * 3) * 0.05, ratio, w); g.restore();
}

// The few things drawn around her: echolocation, sleepy z's and the fish she chases.
// Echolocation and the fish share the look of her echo field: soft light in water.
// Drawn on a flat canvas above her, in screen pixels. Nothing alive = no cost.

import './prey.js';
import { drawMeal } from './meal.js';
const Prey = globalThis.OrcaPrey;      // the animals themselves
const CREAM = '245,239,219', NAVY = '22,58,82';      // paper and ink of design 12, Sea chart: seen on light and on dark desktops
const rand = (a, b) => a + Math.random() * (b - a);

export function createFx(stage) {
  const canvas = document.createElement('canvas');
  canvas.style.zIndex = '2';
  canvas.style.pointerEvents = 'none';
  stage.appendChild(canvas);
  const g = canvas.getContext('2d');
  const items = [];
  let fish = null;
  let school = null;           // herring, all together: { t, alpha, fish: [{ x, y, a, still }] }
  let prop = null;
  let meal = null;             // the fish in her mouth
  let bubbles = [];
  let bubbleIn = 0;
  let dirty = false;

  return {
    // echolocation: arcs spreading the way she is facing
    // three lines in a row, evenly apart, like a click train
    sonar(x, y, dir, size) {
      for (let i = 0; i < 3; i++) items.push({ type: 'arc', age: -i * 0.3, x, y, dir, reach: size * 1.3, life: 1.9, beside: i === 0 });
    },
    snore(x, y) { items.push({ type: 'z', age: 0, x, y, vx: rand(6, 16), vy: -22, r: rand(13, 20), life: 2.8 }); },
    setFish(f) { fish = f; },
    setMeal(m) { meal = m; dirty = true; },
    setSchool(s) { school = s; },
    // something she plays with: a function that draws it, called every frame (kelp, pebbles, ice, a salmon on her head)
    setProp(p) { prop = p; },
    puff(x, y, n = 4) { for (let i = 0; i < n; i++) bubbles.push({ x: x + rand(-14, 14), y: y + rand(-6, 6), r: rand(1.5, 4), age: 0, life: rand(0.8, 1.8) }); },
    // the thud of a tail slap under water: a ring of pressure and a burst of bubbles
    thud(x, y, size) {
      items.push({ type: 'ring', age: 0, x, y, reach: size, life: 0.8 });
      for (let i = 0; i < 16; i++) bubbles.push({ x: x + rand(-1, 1) * size * 0.35, y: y + rand(-1, 1) * size * 0.25, r: rand(1.5, 4.5), age: 0, life: rand(0.8, 2) });
    },

    update(dt, W, H) {
      if (!items.length && !fish && !school && !prop && !meal && !bubbles.length && !dirty) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);          // sharp on a Retina screen
      if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) { canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio); }
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, W, H);
      dirty = items.length > 0 || !!fish || !!school || !!prop || !!meal;

      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { items.splice(i, 1); continue; }
        if (p.age < 0) continue;                       // waiting for its turn in the click train
        g.globalAlpha = 1;
        if (p.type === 'ring') {
          const r = p.reach * (1 - Math.pow(1 - k, 2.5));
          for (const q of [r, r * 0.82]) for (const [w, a, c] of [[4.4, 0.45, NAVY], [1.6, 0.9, CREAM]]) { g.strokeStyle = `rgba(${c},${(a * (1 - k) * (q === r ? 1 : 0.6)).toFixed(3)})`; g.lineWidth = w; g.beginPath(); g.ellipse(p.x, p.y, q, q * 0.72, 0, 0, 7); g.stroke(); }
        } else if (p.type === 'arc') {
          // a soft wavering ribbon that fades to nothing at both ends, in layers: bloom, glow, bright core
          const ease = 1 - Math.pow(1 - k, 1.25);          // an even pace, so the lines keep their distance
          const r = 12 + p.reach * ease;
          const env = Math.sin(Math.PI * Math.min(1, k * 1.15));
          const mid = p.dir > 0 ? 0 : Math.PI;
          const half = 0.62 + 0.18 * ease;
          // depth lines from a sea chart: fine cream over navy ink, the first of each three with a fainter one beside it, fading at both ends
          g.lineCap = 'round'; g.lineJoin = 'round';
          for (const [out, f] of p.beside ? [[0, 1], [6, 0.5]] : [[0, 1]]) {
            const pts = [];
            for (let j = 0; j <= 14; j++) {
              const ang = mid - half + (2 * half * j) / 14;
              const wob = 1 + 0.045 * Math.sin(ang * 4 + 0.6);
              pts.push([p.x + Math.cos(ang) * (r + out) * wob, p.y + Math.sin(ang) * (r + out) * wob * 0.9]);
            }
            for (const [w, a, c] of [[4.4, 0.5, NAVY], [1.6, 0.95, CREAM]]) {
              const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[14][0], pts[14][1]), on = `rgba(${c},${(a * env * f).toFixed(3)})`;
              gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(0.3, on); gr.addColorStop(0.7, on); gr.addColorStop(1, `rgba(${c},0)`);
              g.strokeStyle = gr; g.lineWidth = w;
              g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
              for (let j = 1; j < 14; j++) g.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
              g.stroke();
            }
          }
        } else {
          g.globalAlpha = Math.min(1, p.age * 6) * (1 - k);
          g.strokeStyle = '#4696c8';
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          g.font = `300 ${p.r}px -apple-system, system-ui, sans-serif`;
          g.lineWidth = 2.5;
          g.fillStyle = '#e6f6ff';
          g.strokeText('z', p.x, p.y);
          g.fillText('z', p.x, p.y);
        }
      }

      g.globalAlpha = 1;
      if (prop) { g.save(); prop(g, ratio, Prey); g.restore(); g.globalAlpha = 1; }
      if (meal) drawMeal(g, meal, ratio);
      if (school) {                       // small and many: one simple shape each, silver side to you as they turn
        for (const f of school.fish) {
          g.save(); g.globalAlpha = school.alpha * (f.alpha === undefined ? 1 : f.alpha); g.translate(f.x, f.y);
          // heading left, it is mirrored rather than swimming on its back; stunned, it does roll over
          const back = !f.still && Math.cos(f.a) < 0; g.rotate(back ? f.a - Math.PI : f.a); g.scale((back ? -1 : 1) * f.size, f.size * (f.still ? -1 : 1));
          Prey.draw(g, 'herring', f.still ? 0.25 : school.t * 2.4 + f.seed, ratio);
          g.restore();
        }
      }
      g.globalAlpha = 1;
      if (fish) {
        if (fish.kind === 'seal') {          // seals breathe out as they dive; fish leave no bubbles
          bubbleIn -= dt;
          if (bubbleIn <= 0) { bubbleIn = rand(0.25, 0.5); bubbles.push({ x: fish.x + fish.dir * 58, y: fish.y - 6 + rand(-3, 3), r: rand(1.5, 3.2), age: 0, life: rand(1.2, 2) }); }
        }
        g.save();
        g.translate(fish.x, fish.y);
        g.scale(fish.dir, 1);
        Prey.draw(g, fish.kind || 'herring', fish.t * { seal: 0.9, lumpfish: 1.1, salmon: 1.5 }[fish.kind] || fish.t * 1.9, ratio);
        g.restore();
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.age += dt; b.y -= 22 * dt; b.x += Math.sin(b.age * 5) * 4 * dt;
        const k = b.age / b.life;
        if (k >= 1) { bubbles.splice(i, 1); continue; }
        g.globalAlpha = Math.sin(Math.PI * k) * 0.7;
        for (const [w, c, a] of [[2.8, NAVY, 0.5], [1.1, CREAM, 1]]) { g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = w; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.stroke(); }
      }
      g.globalAlpha = 1;
      dirty = items.length > 0 || !!fish || !!school || !!prop || !!meal || bubbles.length > 0;
    }
  };
}

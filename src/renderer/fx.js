// The few things drawn around her: echolocation, sleepy z's and the fish she chases.
// Echolocation and the fish share the look of her echo field: soft light in water.
// Drawn on a flat canvas above her, in screen pixels. Nothing alive = no cost.

const rand = (a, b) => a + Math.random() * (b - a);

export function createFx(stage) {
  const canvas = document.createElement('canvas');
  canvas.style.zIndex = '2';
  canvas.style.pointerEvents = 'none';
  stage.appendChild(canvas);
  const g = canvas.getContext('2d');
  const items = [];
  let fish = null;
  let bubbles = [];
  let bubbleIn = 0;
  let dirty = false;

  return {
    // echolocation: arcs spreading the way she is facing
    // three soft ripples in a row, each a little rounder and further out, like a click train
    sonar(x, y, dir, size) {
      for (let i = 0; i < 3; i++) items.push({ type: 'arc', age: -i * 0.17, x, y, dir, reach: size * (1.25 + i * 0.12), life: 1.9, seed: rand(0, 6.28) });
    },
    snore(x, y) { items.push({ type: 'z', age: 0, x, y, vx: rand(6, 16), vy: -22, r: rand(13, 20), life: 2.8 }); },
    setFish(f) { fish = f; },

    update(dt, W, H) {
      if (!items.length && !fish && !bubbles.length && !dirty) return;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.clearRect(0, 0, W, H);
      dirty = items.length > 0 || !!fish;

      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { items.splice(i, 1); continue; }
        if (p.age < 0) continue;                       // waiting for its turn in the click train
        g.globalAlpha = 1;
        if (p.type === 'arc') {
          // a soft wavering ribbon that fades to nothing at both ends, in layers: bloom, glow, bright core
          const ease = 1 - Math.pow(1 - k, 2.4);
          const r = 12 + p.reach * ease;
          const env = Math.sin(Math.PI * Math.min(1, k * 1.15));
          const mid = p.dir > 0 ? 0 : Math.PI;
          const half = 0.62 + 0.18 * ease;
          const pts = [];
          for (let j = 0; j <= 14; j++) {
            const ang = mid - half + (2 * half * j) / 14;
            const wob = 1 + 0.045 * Math.sin(ang * 4 + p.seed + p.age * 2.6);
            pts.push([p.x + Math.cos(ang) * r * wob, p.y + Math.sin(ang) * r * wob * 0.9]);
          }
          const grad = (h, l, a) => {
            const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[14][0], pts[14][1]);
            gr.addColorStop(0, `hsla(${h},90%,${l}%,0)`); gr.addColorStop(0.3, `hsla(${h},90%,${l}%,${a})`);
            gr.addColorStop(0.7, `hsla(${h},90%,${l}%,${a})`); gr.addColorStop(1, `hsla(${h},90%,${l}%,0)`);
            return gr;
          };
          g.lineCap = 'round'; g.lineJoin = 'round';
          for (const [w, a, h, l] of [[13, 0.10, 190, 64], [6, 0.22, 190, 64], [2, 0.6, 196, 92], [4, 0.28, 285, 88]]) {
            g.strokeStyle = grad(h, l, (a * env).toFixed(3));
            g.lineWidth = w;
            g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
            for (let j = 1; j < 14; j++) g.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
            g.stroke();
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
      if (fish) {
        // a pearl-and-ice fish that glows a little and trails bubbles; its tail sweeps in an S as it swims
        bubbleIn -= dt;
        if (bubbleIn <= 0) { bubbleIn = rand(0.25, 0.5); bubbles.push({ x: fish.x - fish.dir * 20, y: fish.y + rand(-3, 3), r: rand(1.5, 3.2), age: 0, life: rand(1.2, 2) }); }
        g.save();
        g.translate(fish.x, fish.y);
        g.scale(fish.dir, 1);
        const sw = Math.sin(fish.t * 11);
        g.shadowColor = 'rgba(120, 225, 255, 0.85)'; g.shadowBlur = 16;
        const body = g.createLinearGradient(0, -8, 0, 8);
        body.addColorStop(0, '#f6feff'); body.addColorStop(0.55, '#bdeefa'); body.addColorStop(1, '#6fc0dc');
        g.fillStyle = body;
        g.beginPath();                                                   // body: pointed nose, slim tail base
        g.moveTo(17, 0);
        g.bezierCurveTo(12, -9, -3, -9, -11, sw * 0.8);
        g.bezierCurveTo(-3, 9, 12, 9, 17, 0);
        g.fill();
        g.fillStyle = 'rgba(170, 232, 250, 0.9)';
        g.beginPath();                                                   // forked tail, swept by the swim
        g.moveTo(-10, sw * 0.8);
        g.quadraticCurveTo(-18, -2 + sw * 4, -26, -9 + sw * 7);
        g.quadraticCurveTo(-21, sw * 5, -26, 9 + sw * 7);
        g.quadraticCurveTo(-18, 2 + sw * 4, -10, sw * 0.8);
        g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255, 255, 255, 0.55)'; g.lineWidth = 1;    // a faint shimmer along the back
        g.beginPath(); g.moveTo(12, -3); g.quadraticCurveTo(2, -6, -6, -2 + sw * 0.4); g.stroke();
        g.fillStyle = '#0d2c3d';
        g.beginPath(); g.arc(10, -1.5, 1.7, 0, 7); g.fill();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(10.5, -2, 0.6, 0, 7); g.fill();
        g.restore();
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.age += dt; b.y -= 22 * dt; b.x += Math.sin(b.age * 5) * 4 * dt;
        const k = b.age / b.life;
        if (k >= 1) { bubbles.splice(i, 1); continue; }
        g.globalAlpha = Math.sin(Math.PI * k) * 0.7;
        g.strokeStyle = '#bff3ff'; g.lineWidth = 1.2;
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.stroke();
      }
      g.globalAlpha = 1;
      dirty = items.length > 0 || !!fish || bubbles.length > 0;
    }
  };
}

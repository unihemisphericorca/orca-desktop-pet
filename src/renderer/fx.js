// Dreamlike water: glassy droplets, iridescent ripples and bubbles, ribbons off the tail and
// fine stardust. Drawn on a flat canvas above her, in screen pixels. Nothing alive = no cost.

// icy blue, turquoise, soft lavender, pearl
const PALETTE = [[170, 222, 255], [96, 214, 214], [190, 170, 244], [236, 246, 255]];
const MAX = 420;                    // upper limit on things alive at once

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// a colour that drifts through the palette, for the iridescence
function shift(t) {
  const i = Math.floor(t) % PALETTE.length, k = t - Math.floor(t);
  const a = PALETTE[i], b = PALETTE[(i + 1) % PALETTE.length];
  return [0, 1, 2].map((n) => Math.round(a[n] + (b[n] - a[n]) * k));
}

// glows and bubbles are painted once and reused, which keeps every frame cheap
function sprite(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size / 2);
  return c;
}
const GLOWS = PALETTE.map((colour) => sprite(32, (g, r) => {
  const f = g.createRadialGradient(r, r, 0, r, r, r);
  f.addColorStop(0, 'rgba(255,255,255,0.95)');
  f.addColorStop(0.28, rgba(colour, 0.85));
  f.addColorStop(1, rgba(colour, 0));
  g.fillStyle = f;
  g.fillRect(0, 0, r * 2, r * 2);
}));
const BUBBLE = sprite(48, (g, r) => {
  const body = g.createRadialGradient(r, r, r * 0.35, r, r, r - 2);
  body.addColorStop(0, 'rgba(170,222,255,0)');
  body.addColorStop(0.8, 'rgba(120,205,235,0.20)');
  body.addColorStop(1, 'rgba(60,160,200,0.55)');
  g.fillStyle = body;
  g.beginPath(); g.arc(r, r, r - 2, 0, 7); g.fill();
  g.lineWidth = 2;                                  // iridescent rim
  [[0, 2, 'rgba(190,170,244,0.9)'], [2.1, 3.9, 'rgba(96,214,214,0.9)'], [4.2, 6, 'rgba(236,246,255,0.9)']]
    .forEach(([a, b, colour]) => { g.strokeStyle = colour; g.beginPath(); g.arc(r, r, r - 3, a, b); g.stroke(); });
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.ellipse(r * 0.66, r * 0.62, r * 0.17, r * 0.1, -0.7, 0, 7); g.fill();
});

export function createFx(stage) {
  const canvas = document.createElement('canvas');
  canvas.style.zIndex = '2';
  canvas.style.pointerEvents = 'none';
  stage.appendChild(canvas);
  const g = canvas.getContext('2d');
  const items = [];
  let ribbon = [];
  let fish = null;
  let power = 1;          // how fast she is moving: splashes are sized by it
  let clock = 0;
  let dirty = false;

  const add = (item) => { if (items.length < MAX) items.push({ age: 0, hue: rand(0, 4), ...item }); };
  const dust = (x, y, n, spread) => {
    for (let i = 0; i < n; i++) {
      add({ type: 'dust', x: x + rand(-spread, spread), y: y + rand(-spread, spread), vx: rand(-18, 18),
        vy: rand(-26, 8), r: rand(1.5, 3.6), life: rand(0.8, 1.8) });
    }
  };

  const api = {
    setPower(v) { power = v; },

    // water lifted out of the surface, rising softly and drifting back
    spray(x, y, n, speed, spread = 0.5, aim = -Math.PI / 2) {
      const count = Math.round(n * 0.6 * power);
      for (let i = 0; i < count; i++) {
        const a = aim + rand(-spread, spread) * rand(0.4, 1), v = speed * rand(0.3, 0.9) * (0.6 + 0.4 * power);
        add({ type: 'drop', x: x + rand(-14, 14), y: y + rand(-4, 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          r: rand(1.4, 4.2), life: rand(0.9, 1.9), wait: rand(0, 0.22) });
      }
      dust(x, y, Math.round(count * 0.35), 18);
    },
    bubbles(x, y, n, spread = 16) {
      for (let i = 0; i < n; i++) {
        add({ type: 'bubble', x: x + rand(-spread, spread), y: y + rand(-spread, spread) * 0.5, vy: rand(-46, -16),
          r: rand(2.5, 8), life: rand(1.4, 3), wait: rand(0, 0.4) });
      }
    },
    // soft circles spreading on the invisible surface, one after another
    ripple(x, y, size) {
      const reach = size * (0.75 + 0.25 * power);
      for (let i = 0; i < 3; i++) add({ type: 'ring', x, y, reach: reach * (1 - i * 0.18), squash: 0.24, vy: 0, life: 2.1, wait: i * 0.24 });
      dust(x, y, 5, size * 0.2);
    },
    bubbleRing(x, y, size) {
      add({ type: 'ring', x, y, reach: size * 0.42, squash: 0.42, vy: -36, life: 3.6, thick: 3.2 });
      dust(x, y, 8, size * 0.12);
    },
    sonar(x, y, dir, size) { add({ type: 'arc', x, y, dir, reach: size * 1.4, life: 1.6 }); },
    snore(x, y) { add({ type: 'text', x, y, vx: rand(6, 16), vy: -22, r: rand(13, 20), life: 2.8 }); },
    // call with her tail position whenever it is sweeping fast; the points join into a ribbon
    ribbonPoint(x, y, speed) {
      if (ribbon.length < 90) ribbon.push({ x, y, age: 0, width: clamp(speed / 18, 6, 22) });
      if (Math.random() < 0.25) dust(x, y, 1, 8);
      if (Math.random() < 0.06) api.bubbles(x, y, 1, 6);
    },
    setFish(f) { fish = f; },

    update(dt, W, H) {
      if (!items.length && !ribbon.length && !fish && !dirty) return;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.clearRect(0, 0, W, H);
      dirty = items.length > 0 || ribbon.length > 0 || !!fish;
      clock += dt;
      g.lineCap = 'round';

      drawRibbon(dt);

      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        if (p.wait > 0) { p.wait -= dt; continue; }
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) {
          items.splice(i, 1);
          if (p.type === 'drop' && Math.random() < 0.5) dust(p.x, p.y, 2, 3);   // dissolves
          continue;
        }
        const fade = Math.min(1, p.age * 6) * (1 - k * k);       // eases in and out
        const colour = shift(p.hue + clock * 0.6);
        g.globalAlpha = fade;

        if (p.type === 'drop') {
          const drag = Math.exp(-1.3 * dt);
          p.vx *= drag; p.vy = p.vy * drag + 230 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const speed = Math.hypot(p.vx, p.vy);
          const long = p.r * (1 + Math.min(1.6, speed / 160));     // stretched along its path
          const shimmer = 0.75 + 0.25 * Math.sin(p.age * 11 + p.hue * 7);
          g.drawImage(GLOWS[Math.floor(p.hue)], p.x - p.r * 2.4, p.y - p.r * 2.4, p.r * 4.8, p.r * 4.8);
          g.beginPath();
          g.ellipse(p.x, p.y, long, p.r * (1 - k * 0.5), Math.atan2(p.vy, p.vx), 0, 7);
          g.fillStyle = rgba(colour, 0.35 * shimmer);
          g.fill();
          g.lineWidth = 0.9;
          g.strokeStyle = rgba([58, 156, 190], 0.65);
          g.stroke();
          g.fillStyle = `rgba(255,255,255,${0.9 * shimmer})`;
          g.beginPath(); g.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.28, 0, 7); g.fill();
        } else if (p.type === 'dust') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vx *= Math.exp(-0.9 * dt); p.vy *= Math.exp(-0.9 * dt);
          const s = p.r * (1.6 + Math.sin(p.age * 9 + p.hue * 5)) * 1.6;      // twinkle
          g.drawImage(GLOWS[Math.floor(p.hue)], p.x - s / 2, p.y - s / 2, s, s);
        } else if (p.type === 'bubble') {
          p.y += p.vy * dt;
          p.x += Math.sin(p.age * 3 + p.hue * 3) * 12 * dt;
          const s = p.r * 2 * (0.8 + 0.2 * Math.min(1, p.age * 2));
          g.drawImage(BUBBLE, p.x - s / 2, p.y - s / 2, s, s);
        } else if (p.type === 'ring') {
          const r = 6 + p.reach * (1 - Math.pow(1 - k, 2.4));     // fast, then settling
          p.y += p.vy * dt;
          const paint = g.createLinearGradient(p.x - r, p.y, p.x + r, p.y);
          for (let n = 0; n <= 3; n++) paint.addColorStop(n / 3, rgba(shift(p.hue + n * 0.9 + clock * 0.8), 0.95));
          g.beginPath(); g.ellipse(p.x, p.y, r, r * p.squash, 0, 0, 7);
          const thick = (p.thick || 1.6) * (1 - k * 0.6);
          g.strokeStyle = 'rgba(70,170,205,0.22)'; g.lineWidth = thick * 4.5; g.stroke();   // halo
          g.strokeStyle = paint; g.lineWidth = thick * 1.7; g.stroke();
          g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = thick * 0.5; g.stroke();
        } else if (p.type === 'arc') {
          const r = 10 + p.reach * (1 - Math.pow(1 - k, 1.8));
          const mid = p.dir > 0 ? 0 : Math.PI;
          g.beginPath(); g.arc(p.x, p.y, r, mid - 0.65, mid + 0.65);
          g.strokeStyle = rgba([70, 170, 205], 0.2); g.lineWidth = 8; g.stroke();
          g.strokeStyle = rgba(colour, 0.9); g.lineWidth = 2.2; g.stroke();
        } else if (p.type === 'text') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          g.font = `300 ${p.r}px -apple-system, system-ui, sans-serif`;
          g.strokeStyle = 'rgba(70,150,200,0.7)'; g.lineWidth = 2.5; g.strokeText('z', p.x, p.y);
          g.fillStyle = rgba(colour, 1); g.fillText('z', p.x, p.y);
        }
      }

      if (fish) drawFish();
      g.globalAlpha = 1;
    }
  };

  // a tapering sheet of water through the recent tail positions
  function drawRibbon(dt) {
    for (const p of ribbon) { p.age += dt; p.y += 10 * dt; }
    ribbon = ribbon.filter((p) => p.age < 0.9);
    g.globalAlpha = 1;
    for (let i = 1; i < ribbon.length; i++) {
      const a = ribbon[i - 1], b = ribbon[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 120) continue;       // a new stroke
      const left = 1 - b.age / 0.9;
      const wave = Math.sin(b.age * 9 + i * 0.5) * 3;
      const colour = shift(i * 0.12 + clock);
      g.beginPath();
      g.moveTo(a.x, a.y + wave);
      g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - wave, b.x, b.y + wave);
      g.strokeStyle = rgba(colour, 0.34 * left);
      g.lineWidth = b.width * left;
      g.stroke();
      g.strokeStyle = rgba([232, 248, 255], 0.75 * left);
      g.lineWidth = 1.1;
      g.stroke();
    }
  }

  function drawFish() {
    g.globalAlpha = 1;
    g.save();
    g.translate(fish.x, fish.y);
    g.scale(fish.dir, 1);
    const wag = Math.sin(fish.t * 16) * 4;
    g.drawImage(GLOWS[1], -22, -18, 44, 36);
    g.fillStyle = 'rgba(180,220,235,0.9)'; g.strokeStyle = 'rgba(55,110,140,0.9)'; g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(0, 0, 14, 6, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-12, 0); g.lineTo(-23, -7 + wag); g.lineTo(-23, 7 + wag); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#16242e'; g.beginPath(); g.arc(8, -1.5, 1.5, 0, 7); g.fill();
    g.restore();
  }

  return api;
}

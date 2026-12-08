// Water effects (spray, splashes, bubbles, sonar, a fish) drawn on a flat canvas above her.
// Everything is in screen pixels. When nothing is alive it costs nothing.

export function createFx(stage) {
  const canvas = document.createElement('canvas');
  canvas.style.zIndex = '2';
  canvas.style.pointerEvents = 'none';
  stage.appendChild(canvas);
  const g = canvas.getContext('2d');
  const items = [];
  let fish = null;
  let dirty = false;

  const rand = (a, b) => a + Math.random() * (b - a);
  const add = (item) => { if (items.length < 260) items.push({ age: 0, ...item }); };

  const api = {
    // water thrown into the air; falls back down
    spray(x, y, n, speed, spread = 0.5, aim = -Math.PI / 2) {
      for (let i = 0; i < n; i++) {
        const a = aim + rand(-spread, spread), v = speed * rand(0.4, 1);
        add({ type: 'drop', x: x + rand(-4, 4), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(1.2, 3.4), life: rand(0.7, 1.4) });
      }
    },
    bubbles(x, y, n, spread = 16) {
      for (let i = 0; i < n; i++) {
        add({ type: 'bubble', x: x + rand(-spread, spread), y: y + rand(-spread, spread) * 0.5, vy: rand(-55, -22), r: rand(2, 5.5), life: rand(1, 2.4) });
      }
    },
    // flat ring on a water surface
    ripple(x, y, size) { add({ type: 'ring', x, y, r: size * 0.2, vr: size * 0.9, squash: 0.24, life: 1.3, vy: 0, width: 2 }); },
    // a bubble ring that drifts upward and widens
    bubbleRing(x, y, size) { add({ type: 'ring', x, y, r: size * 0.07, vr: size * 0.09, squash: 0.42, life: 3.4, vy: -40, width: 4 }); },
    // echolocation: arcs spreading the way she is facing
    sonar(x, y, dir, size) { add({ type: 'arc', x, y, dir, r: 10, vr: size * 1.1, life: 1.3 }); },
    snore(x, y) { add({ type: 'text', text: 'z', x, y, vx: rand(6, 16), vy: -24, r: rand(13, 20), life: 2.6 }); },
    setFish(f) { fish = f; },

    update(dt, W, H) {
      if (!items.length && !fish && !dirty) return;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.clearRect(0, 0, W, H);
      dirty = items.length > 0 || !!fish;

      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.age += dt;
        if (p.age >= p.life) { items.splice(i, 1); continue; }
        const left = 1 - p.age / p.life;
        g.globalAlpha = Math.min(1, left * 1.6);
        g.strokeStyle = '#2f9fd0';
        g.fillStyle = '#d9f6ff';
        g.lineWidth = 1;

        if (p.type === 'drop') {
          p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); g.stroke();
        } else if (p.type === 'bubble') {
          p.y += p.vy * dt; p.x += Math.sin(p.age * 6 + p.r) * 14 * dt;
          g.lineWidth = 1.4;
          g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.stroke();
        } else if (p.type === 'ring') {
          p.r += p.vr * dt; p.y += p.vy * dt;
          g.lineWidth = p.width + 2; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * p.squash, 0, 0, 7); g.stroke();
          g.lineWidth = p.width * 0.6; g.strokeStyle = '#eafcff'; g.stroke();
        } else if (p.type === 'arc') {
          p.r += p.vr * dt;
          const mid = p.dir > 0 ? 0 : Math.PI;
          g.lineWidth = 3;
          g.beginPath(); g.arc(p.x, p.y, p.r, mid - 0.7, mid + 0.7); g.stroke();
        } else if (p.type === 'text') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          g.font = `bold ${p.r}px -apple-system, system-ui, sans-serif`;
          g.lineWidth = 3; g.strokeText(p.text, p.x, p.y); g.fillText(p.text, p.x, p.y);
        }
      }

      if (fish) {
        g.globalAlpha = 1;
        g.save();
        g.translate(fish.x, fish.y);
        g.scale(fish.dir, 1);
        const wag = Math.sin(fish.t * 16) * 4;
        g.fillStyle = '#b9c8d2'; g.strokeStyle = '#3d5566'; g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(0, 0, 15, 6.5, 0, 0, 7); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-13, 0); g.lineTo(-24, -7 + wag); g.lineTo(-24, 7 + wag); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#16242e'; g.beginPath(); g.arc(8, -1.5, 1.6, 0, 7); g.fill();
        g.restore();
      }
      g.globalAlpha = 1;
    }
  };
  return api;
}

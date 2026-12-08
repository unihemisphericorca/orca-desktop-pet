// The few things drawn around her: echolocation arcs, sleepy z's and the fish she chases.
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
  let dirty = false;

  return {
    // echolocation: arcs spreading the way she is facing
    sonar(x, y, dir, size) { items.push({ type: 'arc', age: 0, x, y, dir, reach: size * 1.4, life: 1.5 }); },
    snore(x, y) { items.push({ type: 'z', age: 0, x, y, vx: rand(6, 16), vy: -22, r: rand(13, 20), life: 2.8 }); },
    setFish(f) { fish = f; },

    update(dt, W, H) {
      if (!items.length && !fish && !dirty) return;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.clearRect(0, 0, W, H);
      dirty = items.length > 0 || !!fish;

      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { items.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, p.age * 6) * (1 - k);
        g.strokeStyle = '#4696c8';
        if (p.type === 'arc') {
          const mid = p.dir > 0 ? 0 : Math.PI;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(p.x, p.y, 10 + p.reach * k, mid - 0.65, mid + 0.65);
          g.stroke();
        } else {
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
        g.save();
        g.translate(fish.x, fish.y);
        g.scale(fish.dir, 1);
        const wag = Math.sin(fish.t * 16) * 4;
        g.fillStyle = '#b4cdda';
        g.strokeStyle = '#376e8c';
        g.lineWidth = 1.3;
        g.beginPath(); g.ellipse(0, 0, 14, 6, 0, 0, 7); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-12, 0); g.lineTo(-23, -7 + wag); g.lineTo(-23, 7 + wag); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#16242e';
        g.beginPath(); g.arc(8, -1.5, 1.5, 0, 7); g.fill();
        g.restore();
      }
    }
  };
}

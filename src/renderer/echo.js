// Echo field: how her words appear.
//
// Not a speech bubble. Orcas talk and see with sound, so her words are drawn as sound moving
// through water: thin rings of light spreading from her head, with the words hanging inside
// them. There is no panel, no border and no tail; everything fades into the desktop.
//
// This file is only the look. It does not decide what she says and it does not touch her
// swimming. Anything can call say(text, mood), and the field takes care of the rest.
//
// It costs nothing while idle: the canvas is hidden and update() returns at once.

const FIELD_W = 1100;
const FIELD_H = 760;
const TAU = Math.PI * 2;

// How each mood changes the light. hue is the main colour, rate how often she pulses, reach
// how far the rings travel, glow how bright, fall makes the motes sink instead of float.
const MOODS = {
  neutral: { hue: 192, rate: 0.9, reach: 1.0, glow: 0.9, pearl: 0.55, fall: 0 },
  happy:   { hue: 188, rate: 1.05, reach: 1.05, glow: 1.0, pearl: 0.6, fall: 0 },
  excited: { hue: 182, rate: 1.7, reach: 1.15, glow: 1.2, pearl: 0.7, fall: 0 },
  playful: { hue: 176, rate: 1.35, reach: 1.0, glow: 1.05, pearl: 0.8, fall: 0 },
  curious: { hue: 197, rate: 0.95, reach: 1.1, glow: 0.95, pearl: 0.5, fall: 0 },
  proud:   { hue: 190, rate: 1.0, reach: 1.1, glow: 1.1, pearl: 1.0, fall: 0, warm: true },
  shy:     { hue: 200, rate: 0.7, reach: 0.7, glow: 0.65, pearl: 0.4, fall: 0 },
  sleepy:  { hue: 214, rate: 0.45, reach: 0.8, glow: 0.55, pearl: 0.35, fall: 0.2 },
  sad:     { hue: 222, rate: 0.55, reach: 0.8, glow: 0.6, pearl: 0.3, fall: 1 },
  sulk:    { hue: 232, rate: 0.6, reach: 0.6, glow: 0.5, pearl: 0.2, fall: 0.5 }
};

const rand = (a, b) => a + Math.random() * (b - a);

export function createEcho(root, opts = {}) {
  const ringsOnly = !!opts.ringsOnly;      // rings with no words: the music card uses this
  const canvas = root.querySelector('canvas');
  const textBox = root.querySelector('.echo-text');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = FIELD_W * dpr;
  canvas.height = FIELD_H * dpr;
  ctx.scale(dpr, dpr);

  let on = false;            // field is visible
  let speaking = false;      // still emitting rings
  let mood = MOODS.neutral;
  let clock = 0;             // seconds since the field woke
  let sayAt = 0;             // when the current message began
  let speakFor = 0;          // how long to hold it
  let pulseIn = 0;           // countdown to the next pulse
  let burst = 0;             // rings still to send in the current pulse
  let burstIn = 0;
  let fadeTimer = null;
  let holding = false;       // a reminder stays until it is dismissed instead of fading by itself
  const rings = [];
  const motes = [];
  // slow light lines that drift through the field, like sunlight on a sandy bottom
  const caustics = [0, 1, 2].map((i) => ({ y: rand(-0.25, 0.25), speed: rand(0.05, 0.11) * (i % 2 ? -1 : 1), phase: rand(0, TAU), amp: rand(10, 24) }));

  // calm, not busy: at most three rings of two lines each, so five or six lines in the water at once
  const MAX_RINGS = 3;

  function sendRing(strong) {
    if (rings.length >= MAX_RINGS) return;
    const reach = 330 * mood.reach * (strong ? 1 : 0.82);
    rings.push({
      born: clock,
      life: rand(4.0, 5.2) / Math.max(0.6, mood.rate * 0.6 + 0.4),
      reach,
      squash: rand(0.62, 0.74),
      tilt: rand(-0.06, 0.06),
      // each ring is a few separate arcs, so it reads as a handful of curved lines and not one clean circle
      arcs: Array.from({ length: 2 }, () => ({
        a: rand(0, TAU), len: rand(1.7, 2.8), alpha: rand(0.4, 1.0), width: rand(0.9, 1.7)
      }))
    });
  }

  function spawnMote(ring) {
    if (motes.length > 54) return;
    const a = rand(0, TAU);
    const r = ((clock - ring.born) / ring.life) * ring.reach;
    motes.push({
      x: Math.cos(a) * r, y: Math.sin(a) * r * ring.squash,
      vx: rand(-4, 4), vy: mood.fall ? rand(4, 12) * mood.fall : rand(-14, -4),
      born: clock, life: rand(2.4, 4.6), size: rand(0.8, 2.1), tw: rand(0, TAU)
    });
  }

  function hsl(h, s, l, a) { return `hsla(${h},${s}%,${l}%,${a})`; }

  // One arc of a ring as a soft, wavering ribbon. The path wobbles with slow waves so it never
  // looks like a drawn circle, and the stroke fades to nothing at both ends so it has no hard cut.
  function ribbon(ring, arc, k, r, u, dx, dy, widths, rgb, alpha) {
    const start = arc.a + u * 0.7 * (k % 2 ? 1 : -1);
    const len = arc.len * (0.85 + 0.15 * Math.sin(clock * 0.8 + arc.a));
    const squash = ring.squash + 0.035 * Math.sin(clock * 0.9 + ring.born * 3);
    const n = 14;
    const pts = [];
    for (let j = 0; j <= n; j++) {
      const ang = start + (len * j) / n;
      const wob = 1 + 0.05 * Math.sin(ang * 3 + clock * 0.7 + arc.a) + 0.028 * Math.sin(ang * 5 - clock * 1.05 + ring.born);
      const x = Math.cos(ang) * r * wob;
      const y = Math.sin(ang) * r * squash * wob;
      pts.push([dx + x * Math.cos(ring.tilt) - y * Math.sin(ring.tilt), dy + x * Math.sin(ring.tilt) + y * Math.cos(ring.tilt)]);
    }
    const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[n][0], pts[n][1]);
    g.addColorStop(0, hsl(rgb[0], rgb[1], rgb[2], 0));
    g.addColorStop(0.3, hsl(rgb[0], rgb[1], rgb[2], alpha.toFixed(3)));
    g.addColorStop(0.7, hsl(rgb[0], rgb[1], rgb[2], alpha.toFixed(3)));
    g.addColorStop(1, hsl(rgb[0], rgb[1], rgb[2], 0));
    ctx.strokeStyle = g;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, f] of widths) {
      ctx.globalAlpha = f;
      ctx.lineWidth = w * (0.85 + 0.3 * Math.sin(clock * 1.3 + arc.a * 2));    // the ribbon swells and thins
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < n; j++) {                                           // smooth through midpoints
        const mx = (pts[j][0] + pts[j + 1][0]) / 2, my = (pts[j][1] + pts[j + 1][1]) / 2;
        ctx.quadraticCurveTo(pts[j][0], pts[j][1], mx, my);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawRing(ring, k) {
    const u = (clock - ring.born) / ring.life;
    if (u < 0 || u >= 1) return;
    const ease = 1 - Math.pow(1 - u, 2.6);               // fast out, then slowly spreading: sound slowing in water
    const r = 22 + ease * ring.reach;
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.1)), 1.1) * (1 - u * 0.15);
    const gl = mood.glow;
    const fr = r / 300;
    // each ribbon is laid down as soft layers: a wide faint bloom, a mid glow, a thin bright core
    const soft = [[14, 0.10], [7, 0.20], [2.2, 0.55]];
    for (const arc of ring.arcs) {
      ribbon(ring, arc, k, r, u, 0, 0, soft, [mood.hue, 95, 64], 0.55 * env * gl * arc.alpha);
      ribbon(ring, arc, k, r, u, 0, 0, [[3, 0.7]], [mood.hue + 14, 80, 92], 0.6 * env * gl * arc.alpha);
      // a pearl fringe, nudged aside, like light bending in water
      ribbon(ring, arc, k, r, u, 2.4 * fr, -1.6 * fr, [[5, 0.35], [1.6, 0.6]], [mood.warm ? 38 : 285, 70, 88], 0.4 * env * mood.pearl);
    }
    if (Math.random() < 0.05 + 0.04 * mood.rate) spawnMote(ring);
  }

  function drawCaustics() {
    ctx.lineWidth = 1.1;
    for (const c of caustics) {
      const y0 = c.y * FIELD_H + ((clock * c.speed * 60) % 40);
      ctx.beginPath();
      for (let x = -FIELD_W / 2; x <= FIELD_W / 2; x += 28) {
        const y = y0 + Math.sin(x * 0.012 + clock * 0.7 + c.phase) * c.amp + Math.sin(x * 0.031 - clock * 0.4) * c.amp * 0.35;
        if (x === -FIELD_W / 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hsl(mood.hue + 8, 80, 85, (0.07 * mood.glow).toFixed(3));
      ctx.stroke();
    }
  }

  function drawMotes(dt) {
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      const u = (clock - m.born) / m.life;
      if (u >= 1) { motes.splice(i, 1); continue; }
      m.x += m.vx * dt; m.y += m.vy * dt;
      const tw = 0.55 + 0.45 * Math.sin(clock * 3 + m.tw);
      const a = Math.sin(Math.PI * u) * tw * mood.glow;
      ctx.fillStyle = hsl(mood.hue + 10, 90, 92, (0.85 * a).toFixed(3));
      ctx.beginPath(); ctx.arc(m.x, m.y, m.size * 1.2, 0, TAU); ctx.fill();
      ctx.fillStyle = hsl(mood.hue, 95, 70, (0.22 * a).toFixed(3));
      ctx.beginPath(); ctx.arc(m.x, m.y, m.size * 4, 0, TAU); ctx.fill();
    }
  }

  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, FIELD_W, FIELD_H);
    ctx.save();
    ctx.translate(FIELD_W / 2, FIELD_H / 2);
    ctx.globalCompositeOperation = 'lighter';
    drawCaustics();
    rings.forEach(drawRing);
    drawMotes(dt);
    ctx.restore();
    // melt the edges: whatever reaches the border of the field fades to nothing
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, FIELD_W / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.9)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(FIELD_W / 2, FIELD_H / 2);
    ctx.scale(1, FIELD_H / FIELD_W);          // an oval fade, matching the oval rings
    ctx.fillStyle = g;
    ctx.fillRect(-FIELD_W / 2, -FIELD_W / 2, FIELD_W, FIELD_W);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  function wake() {
    if (on) return;
    on = true; clock = 0; rings.length = 0; motes.length = 0;
    root.style.display = 'block';
    void root.offsetWidth;
    root.classList.add('on');
  }

  function sleep() {
    on = false; speaking = false;
    root.classList.remove('on');
    root.style.display = 'none';
    textBox.textContent = '';
    textBox.classList.remove('out');
  }

  // dissolve the words outward, then let the rings finish and go
  function dissolve() {
    if (!on || !textBox.childElementCount) return;
    speaking = false; holding = false;
    textBox.classList.add('out');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      root.classList.remove('on');
      fadeTimer = setTimeout(sleep, 700);
    }, 1400);
  }

  function say(text, moodName = 'neutral', opts = {}) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    clearTimeout(fadeTimer);
    if (!on) wake();
    root.classList.add('on');
    mood = MOODS[moodName] || MOODS.neutral;
    root.style.setProperty('--hue', mood.hue);
    root.style.setProperty('--glow', mood.glow);
    textBox.classList.remove('out');
    textBox.textContent = '';
    holding = !!opts.hold;
    if (opts.icon) {                       // a small glowing symbol above the words
      const ic = document.createElement('span');
      ic.className = 'echo-icon';
      ic.textContent = opts.icon;
      textBox.appendChild(ic);
    }
    // words materialise one after another; long messages speed up so they never feel slow
    const step = opts.over ? (opts.over * 0.85) / words.length : Math.min(0.11, 2.0 / words.length);   // over: spread across her voice
    const lead = opts.over ? 0 : 0.25;
    words.forEach((w, i) => {
      const outer = document.createElement('span');
      outer.className = 'w';
      outer.style.setProperty('--d', (lead + i * step).toFixed(2) + 's');
      outer.style.setProperty('--o', (i * 0.025).toFixed(2) + 's');
      const inner = document.createElement('i');
      inner.textContent = w;
      inner.style.animationDelay = (-rand(0, 4)).toFixed(2) + 's';
      outer.appendChild(inner);
      textBox.appendChild(outer);
      textBox.appendChild(document.createTextNode(' '));
    });
    sayAt = clock;
    speakFor = 0.25 + words.length * step + 1.6 + words.length * 0.32;
    speaking = true;
    burst = 3; burstIn = 0; pulseIn = 1.1 / mood.rate;
  }

  // where she is: rings centre on her head; the words float above it, or below when she is near the top
  function place(sx, sy, W, H) {
    root.style.left = sx.toFixed(1) + 'px';
    root.style.top = sy.toFixed(1) + 'px';
    if (ringsOnly) return;
    const below = sy < 250;
    const half = 230;
    const shift = Math.max(half - sx, Math.min(0, W - half - sx));      // keep the words on screen
    textBox.style.left = shift.toFixed(1) + 'px';
    textBox.style.top = (below ? 110 : -92) + 'px';
    textBox.style.transform = below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)';
  }

  function update(dt, sx, sy, W, H) {
    if (!on) return;
    clock += dt;
    place(sx, sy, W, H);
    if (speaking) {
      if (burst > 0) {
        burstIn -= dt;
        if (burstIn <= 0) { sendRing(burst === 3); burst--; burstIn = rand(0.28, 0.55); }
      } else {
        pulseIn -= dt;
        if (pulseIn <= 0) { burst = 2; burstIn = 0; pulseIn = rand(1.3, 2.4) / mood.rate; }
      }
      if (!holding && clock - sayAt > speakFor) dissolve();
    }
    for (let i = rings.length - 1; i >= 0; i--) if (clock - rings[i].born > rings[i].life) rings.splice(i, 1);
    draw(dt);
  }

  // rings with no words, for as long as something is showing (the music card); pace and colour follow the mood
  function ambient(show, moodName) {
    if (moodName) { mood = MOODS[moodName] || MOODS.neutral; root.style.setProperty('--hue', mood.hue); }
    clearTimeout(fadeTimer);
    if (show) {
      if (!on) wake();
      root.classList.add('on');
      if (!speaking) { speaking = true; holding = true; burst = 2; burstIn = 0; pulseIn = 1 / mood.rate; }
    } else if (on) {
      speaking = false; holding = false;
      root.classList.remove('on');
      fadeTimer = setTimeout(sleep, 800);
    }
  }

  return { say, ambient, hush: dissolve, update, isOn: () => on, moods: Object.keys(MOODS) };
}

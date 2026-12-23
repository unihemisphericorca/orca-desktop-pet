// The animals she hunts, drawn from their real anatomy: every body is shaded point by point as a rounded form lit from above.
// Shared by the pet window and her logbook, so it is a plain script that leaves one thing behind: OrcaPrey.
(() => {
  const S = 440, X0 = 484, CY = 170, W = 520, H = 340;       // one body length in drawing points, where the snout is, the middle line
  const at = (u, h) => [X0 - u * S, CY + h * S];             // u: 0 at the snout, 1 at the tail tip. h: down is positive
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const step = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = step(0, 1, x - i), b = step(0, 1, y - j);
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
  };
  // colours down the side of the body: [how far down, colour]
  const down = (stops, v) => { for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], step(stops[i - 1][0], stops[i][0], v)); return stops[stops.length - 1][1]; };
  // dark spots scattered over a grid, each a little out of place
  const spots = (u, h, cell, size, chance, wobble = 0.35) => {
    let d = 9; const x = u / cell, y = h / cell;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const a = Math.floor(x) + i, b = Math.floor(y) + j;
      if (hash(a, b + 7) > chance) continue;
      d = Math.min(d, Math.hypot(x - a - 0.5 - (hash(a, b) - 0.5) * wobble * 2, y - b - 0.5 - (hash(b, a) - 0.5) * wobble * 2) / (0.7 + 0.6 * hash(a + 3, b)));
    }
    return 1 - step(size * 0.75, size * 1.25, d);
  };

  const KINDS = {
    // Atlantic herring: slim, big loose scales, blue-green back, one fin in the middle of the back, lower jaw a little longer
    herring: {
      size: 40, scales: 0.0135, shine: 0.75, gill: 0.185, eye: [0.075, -0.012, 0.0175],
      body: [[0, -0.004, 0.014], [0.04, -0.034, 0.036], [0.12, -0.062, 0.068], [0.25, -0.086, 0.1], [0.4, -0.095, 0.112], [0.55, -0.082, 0.096], [0.7, -0.053, 0.058], [0.81, -0.029, 0.03], [0.86, -0.03, 0.031]],
      skin: (u, h, v) => down([[0, [28, 58, 84]], [0.2, [48, 98, 124]], [0.36, [150, 184, 198]], [0.52, [214, 224, 228]], [0.8, [236, 239, 238]], [1, [214, 220, 222]]], v),
      fins: [{ c: [92, 122, 138], p: [[0.44, -0.088], [0.455, -0.168], [0.49, -0.155], [0.55, -0.1], [0.56, -0.078]] }, { c: [176, 190, 196], p: [[0.66, 0.066], [0.68, 0.096], [0.78, 0.05], [0.79, 0.034]] }, { c: [176, 190, 196], p: [[0.5, 0.1], [0.53, 0.14], [0.56, 0.13], [0.555, 0.092]] }],
      tail: { c: [84, 108, 122], fork: 0.905, spread: 0.125 }, side: { c: [170, 188, 196], p: [[0.2, 0.06], [0.24, 0.1], [0.315, 0.095], [0.215, 0.045]] }
    },
    // Atlantic mackerel: a bullet with wavy dark bars, two fins far apart and a row of finlets before a thin tail
    mackerel: {
      size: 60, scales: 0, shine: 0.9, gill: 0.2, eye: [0.085, -0.014, 0.0165],
      body: [[0, -0.004, 0.008], [0.06, -0.038, 0.038], [0.15, -0.067, 0.067], [0.3, -0.087, 0.088], [0.45, -0.084, 0.087], [0.6, -0.062, 0.065], [0.75, -0.032, 0.033], [0.86, -0.012, 0.012], [0.9, -0.015, 0.015]],
      skin: (u, h, v) => {
        const base = down([[0, [14, 70, 84]], [0.24, [30, 122, 128]], [0.42, [120, 186, 182]], [0.54, [212, 224, 222]], [0.8, [240, 241, 236]], [1, [222, 226, 222]]], v);
        const x = u * 30 + Math.sin(v * 15 + u * 9) * 0.34 + noise(u * 20, v * 6) * 0.45, bar = step(0.52, 0.74, Math.abs((x % 1) * 2 - 1)) * step(0.2, 0.25, u) * (1 - step(0.41, 0.49, v + 0.04 * Math.sin(u * 60)));
        return mix(base, [8, 34, 46], bar * 0.88);
      },
      fins: [{ c: [70, 98, 108], p: [[0.3, -0.082], [0.315, -0.15], [0.35, -0.13], [0.42, -0.088], [0.42, -0.078]] }, { c: [70, 98, 108], p: [[0.58, -0.062], [0.605, -0.108], [0.64, -0.075], [0.665, -0.05]] }, { c: [150, 168, 172], p: [[0.6, 0.06], [0.625, 0.106], [0.655, 0.074], [0.68, 0.048]] },
        ...[0, 1, 2, 3, 4].flatMap((i) => { const u = 0.7 + i * 0.034, h = 0.047 - i * 0.0085; return [{ c: [76, 104, 112], p: [[u, -h + 0.004], [u + 0.022, -h - 0.014], [u + 0.024, -h + 0.007]] }, { c: [150, 168, 172], p: [[u, h - 0.004], [u + 0.022, h + 0.014], [u + 0.024, h - 0.007]] }]; })],
      tail: { c: [64, 88, 98], fork: 0.925, spread: 0.12 }, side: { c: [82, 110, 118], p: [[0.215, 0.0], [0.24, -0.028], [0.305, -0.014], [0.225, 0.028]] }
    },
    // Atlantic salmon in the sea: silver, a few black spots above the middle, the small fatty fin before a broad tail
    salmon: {
      size: 88, scales: 0.0098, shine: 0.7, gill: 0.2, eye: [0.072, -0.016, 0.0125],
      body: [[0, -0.008, 0.012], [0.05, -0.04, 0.038], [0.13, -0.07, 0.068], [0.28, -0.103, 0.104], [0.42, -0.112, 0.114], [0.58, -0.096, 0.097], [0.72, -0.062, 0.06], [0.81, -0.041, 0.039], [0.87, -0.047, 0.046]],
      skin: (u, h, v) => {
        const base = down([[0, [38, 58, 72]], [0.2, [70, 98, 112]], [0.38, [152, 172, 180]], [0.54, [208, 215, 216]], [0.8, [238, 238, 234]], [1, [218, 220, 218]]], v);
        return mix(base, [22, 28, 32], 0.85 * spots(u, h, 0.04, 0.13, 0.5) * (1 - step(0.4, 0.5, v)) * step(0.07, 0.12, u));
      },
      fins: [{ c: [84, 100, 108], p: [[0.41, -0.108], [0.43, -0.185], [0.47, -0.17], [0.535, -0.112], [0.535, -0.098]] }, { c: [90, 104, 110], p: [[0.735, -0.056], [0.765, -0.092], [0.782, -0.085], [0.768, -0.048]] }, { c: [168, 176, 176], p: [[0.665, 0.074], [0.69, 0.138], [0.725, 0.118], [0.76, 0.048]] }, { c: [168, 176, 176], p: [[0.5, 0.106], [0.53, 0.158], [0.565, 0.146], [0.555, 0.098]] }],
      tail: { c: [74, 88, 96], fork: 0.965, spread: 0.122 }, side: { c: [128, 142, 148], p: [[0.205, 0.062], [0.235, 0.112], [0.315, 0.118], [0.22, 0.042]] }
    },
    // Lumpfish, a female full of eggs: round as a ball, blue-green, a high ridge on the back and rows of bony knobs
    lumpfish: {
      size: 66, scales: 0, shine: 0.22, gill: 0.25, eye: [0.115, -0.05, 0.027], knobs: true,
      body: [[0, -0.05, 0.045], [0.03, -0.105, 0.098], [0.12, -0.178, 0.16], [0.27, -0.258, 0.204], [0.4, -0.282, 0.216], [0.54, -0.225, 0.2], [0.68, -0.125, 0.13], [0.78, -0.062, 0.066], [0.84, -0.058, 0.06]],
      skin: (u, h, v) => {
        const base = down([[0, [64, 96, 98]], [0.35, [96, 138, 132]], [0.65, [146, 178, 162]], [1, [206, 214, 192]]], v);
        return mix(mix(base, [40, 70, 74], 0.5 * step(0.35, 0.8, 0.6 * noise(u * 13 + h * 6, h * 13 - u * 5) + 0.4 * noise(u * 31 - h * 14, h * 31 + u * 13))), [214, 226, 206], 0.22 * step(0.5, 0.95, noise(u * 70 + h * 40, h * 70 - u * 40)));
      },
      fins: [{ c: [88, 124, 120], p: [[0.6, -0.17], [0.655, -0.235], [0.735, -0.2], [0.775, -0.06]] }, { c: [104, 138, 130], p: [[0.6, 0.165], [0.655, 0.22], [0.735, 0.19], [0.775, 0.062]] }],
      tail: { c: [92, 126, 122], fork: 0.985, spread: 0.105 }, side: { c: [112, 148, 138], p: [[0.27, 0.0], [0.33, -0.045], [0.425, 0.02], [0.4, 0.105], [0.3, 0.1]] }
    },
    // Harbour seal: short blunt face, whiskers, small front flippers, a grey coat full of dark spots
    seal: {
      size: 128, scales: 0, shine: 0.3, gill: 0, eye: [0.062, -0.022, 0.0135],
      body: [[0, -0.004, 0.03], [0.02, -0.026, 0.044], [0.055, -0.05, 0.054], [0.1, -0.067, 0.062], [0.17, -0.069, 0.078], [0.27, -0.088, 0.108], [0.42, -0.114, 0.13], [0.58, -0.105, 0.114], [0.74, -0.064, 0.07], [0.85, -0.031, 0.036], [0.89, -0.02, 0.026]],
      skin: (u, h, v) => {
        const base = mix(down([[0, [78, 86, 92]], [0.35, [120, 128, 131]], [0.68, [172, 174, 170]], [1, [204, 201, 192]]], v), [92, 98, 102], 0.3 * noise(u * 14, h * 14));
        const s = Math.max(spots(u, h, 0.03, 0.27, 0.72, 0.5), 0.8 * spots(u + 0.4, h + 0.2, 0.019, 0.25, 0.45, 0.5));
        return mix(base, [40, 45, 50], s * 0.78 * (1 - 0.55 * step(0.5, 0.95, v)) * step(0.07, 0.15, u));
      },
      fins: [{ c: [84, 90, 94], solid: true, p: [[0.86, -0.022], [0.92, -0.035], [0.995, -0.052], [0.985, -0.018], [0.93, 0.008], [0.87, 0.012]] }, { c: [70, 76, 80], solid: true, p: [[0.86, 0.0], [0.92, 0.012], [0.99, 0.04], [0.965, 0.06], [0.91, 0.045], [0.86, 0.032]] }],
      side: { c: [92, 98, 102], solid: true, p: [[0.245, 0.055], [0.255, 0.118], [0.3, 0.165], [0.35, 0.168], [0.345, 0.125], [0.315, 0.062]] }
    }
  };

  // a smooth line through the body's measured widths
  function profile(rows, u, k) {
    let i = 1; while (i < rows.length - 1 && rows[i][0] < u) i++;
    const a = rows[i - 1], b = rows[i], p = rows[i - 2] || a, n = rows[i + 1] || b, d = b[0] - a[0], t = Math.min(1, Math.max(0, (u - a[0]) / d));
    const m0 = (i > 1 ? (b[k] - p[k]) / (b[0] - p[0]) : (b[k] - a[k]) / d * 1.6) * d, m1 = (n === b ? (b[k] - a[k]) / d : (n[k] - a[k]) / (n[0] - a[0])) * d;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1;
  }
  const rgba = (c, a) => `rgba(${c.map((x) => Math.max(0, Math.min(255, Math.round(x)))).join()}, ${a})`;
  function outline(g, pts) {
    g.beginPath(); g.moveTo(...at(...pts[0]));
    for (let i = 1; i < pts.length - 1; i++) { const [x, y] = at(...pts[i]), [nx, ny] = i === pts.length - 2 ? at(...pts[i + 1]) : at((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.quadraticCurveTo(x, y, nx, ny); }
    g.closePath();
  }
  function fin(g, f, over) {
    const ys = f.p.map((p) => at(...p)[1]), top = Math.min(...ys), low = Math.max(...ys), up = f.p[0][1] > f.p[1][1];
    const shade = g.createLinearGradient(0, top, 0, low), solid = f.solid || over;
    shade.addColorStop(up ? 1 : 0, rgba(mix(f.c, [20, 30, 38], 0.22), solid ? 0.98 : 0.95)); shade.addColorStop(up ? 0 : 1, rgba(mix(f.c, [255, 255, 255], 0.22), f.solid ? 0.98 : 0.72));
    g.save(); outline(g, f.p); g.fillStyle = shade; g.fill(); g.strokeStyle = rgba(mix(f.c, [15, 25, 32], 0.45), 0.6); g.lineWidth = 1.3; g.stroke(); g.clip();
    const a = at(...f.p[0]), b = at(...f.p[f.p.length - 1]), rays = f.solid ? 5 : 13;      // the rays that hold a fin open
    const far = f.p.slice(1, -1).map((p) => at(...p)); if (far.length === 1) far.push(far[0]);
    g.strokeStyle = rgba(mix(f.c, [15, 25, 32], 0.5), f.solid ? 0.35 : 0.42); g.lineWidth = f.solid ? 2 : 1.4;
    for (let i = 0; i <= rays; i++) {
      const k = i / rays, j = k * (far.length - 1), n = Math.min(far.length - 2, Math.floor(j)), q = j - n;
      g.beginPath(); g.moveTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); g.lineTo(far[n][0] + (far[n + 1][0] - far[n][0]) * q, far[n][1] + (far[n + 1][1] - far[n][1]) * q); g.stroke();
    }
    g.restore();
  }
  function tail(g, t, end) {
    const u = end[0] - 0.012, a = end[1] * 0.92, b = end[2] * 0.92;
    for (const s of [-1, 1]) {
      const root = s < 0 ? a : b;
      g.save(); g.beginPath(); g.moveTo(...at(u, 0)); g.lineTo(...at(u, root));
      g.bezierCurveTo(...at(u + 0.03, root * 1.5), ...at(0.95, s * t.spread * 0.8), ...at(1, s * t.spread));
      g.bezierCurveTo(...at(1.0, s * t.spread * 0.75), ...at(t.fork + 0.012, s * t.spread * 0.35), ...at(t.fork, 0)); g.closePath();
      const c = g.createLinearGradient(at(u, 0)[0], 0, at(1, 0)[0], 0); c.addColorStop(0, rgba(t.c, 1)); c.addColorStop(0.7, rgba(mix(t.c, [255, 255, 255], 0.14), 0.88)); c.addColorStop(1, rgba(mix(t.c, [15, 25, 32], 0.3), 0.85));
      g.fillStyle = c; g.fill(); g.strokeStyle = rgba(mix(t.c, [15, 25, 32], 0.45), 0.6); g.lineWidth = 1.3; g.stroke(); g.clip();
      g.strokeStyle = rgba(mix(t.c, [15, 25, 32], 0.5), 0.4);
      for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(...at(u, root * i / 10)); g.quadraticCurveTo(...at(0.94, s * t.spread * 0.6 * i / 10), ...at(1.01, s * t.spread * i / 10)); g.stroke(); }
      g.restore();
    }
  }

  const drawn = {};
  function sprite(id) {
    if (drawn[id]) return drawn[id];
    const k = KINDS[id], c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), end = k.body[k.body.length - 1], len = end[0];
    for (const f of k.fins) fin(g, f); if (k.tail) tail(g, k.tail, end);
    // the body
    const layer = document.createElement('canvas'); layer.width = W; layer.height = H;
    const lg = layer.getContext('2d'), img = lg.createImageData(W, H), px = img.data;
    const LX = 0.3, LY = -0.72, LZ = 0.63;
    for (let x = Math.floor(X0 - len * S); x <= X0; x++) {
      const u = (X0 - x) / S, top = profile(k.body, u, 1), bot = profile(k.body, u, 2), slope = (profile(k.body, u + 0.01, 2) - profile(k.body, u + 0.01, 1) - bot + top) / 0.02;
      const y0 = CY + top * S, y1 = CY + bot * S;
      for (let y = Math.max(0, Math.floor(y0 - 1)); y <= Math.min(H - 1, y1 + 1); y++) {
        const cover = Math.min(1, y + 1 - y0, y1 - y, (x - (X0 - len * S)) / 5 + 0.1); if (cover <= 0) continue;
        const h = (y + 0.5 - CY) / S, v = Math.min(1, Math.max(0, (h - top) / (bot - top))), n = v * 2 - 1;
        let ny = n * 0.95, nz = Math.sqrt(Math.max(0, 1 - ny * ny)), nx = Math.max(-0.7, Math.min(0.7, slope * 0.9)) * (0.35 + 0.65 * Math.abs(n));
        let col = k.skin(u, h, v), glint = 1;
        if (k.scales && u > k.gill + 0.012) {                 // overlapping scales: each one catches the light on its own
          const cx = u / k.scales, cy = h / k.scales * 1.15, row = Math.floor(cy), fx = cx + (row % 2 ? 0.5 : 0), a = fx - Math.floor(fx) - 0.5, b = cy - row - 0.5, r = Math.hypot(a - 0.1, b);
          const tilt = (hash(Math.floor(fx), row) - 0.5) * 0.22, edge = step(0.36, 0.6, r), fade = step(0.02, 0.14, v) * (1 - step(0.9, 1, v));
          nx += tilt * fade; ny += (tilt * 0.6 + b * 0.18) * fade; col = mix(col, mix(col, [30, 50, 64], 0.2), edge * fade); glint = 1 - edge * 0.35;
        }
        if (k.knobs) for (const [line, from, to] of [[-0.19, 0.2, 0.62], [-0.02, 0.44, 0.78], [0.11, 0.3, 0.7]]) {        // bony knobs in rows along the side
          const q = (u - from) / (to - from); if (q < 0 || q > 1) continue;
          const lv = line * (1 - 0.55 * q * q), s = 0.046, a = ((u - from) / s % 1 - 0.5) * s, b = h - lv, r = Math.hypot(a, b) / 0.0145;
          if (r < 1.25) { const w = 1 - step(0.8, 1.25, r); nx += -a / 0.0145 * 0.75 * w; ny += b / 0.0145 * 0.75 * w; col = mix(col, [206, 218, 200], 0.5 * w * (1 - r * 0.5)); }
        }
        const l = 1 / Math.hypot(nx, ny, nz), light = Math.max(0, (nx * LX + ny * LY + nz * LZ) * l);
        const hx = LX, hy = LY, hz = LZ + 1, hl = 1 / Math.hypot(hx, hy, hz), spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) * l * hl), 26) * k.shine * glint;
        const rim = 0.2 * Math.pow(1 - nz * l, 2.5);          // a little light from the water round the edge
        let shade = 0.5 + 0.66 * light;
        if (k.gill) { const e = u - k.gill - 0.02 * Math.cos(n * 1.4) + 0.012; shade *= 1 - 0.26 * Math.exp(-(e * e) / 0.00004) * (1 - step(0.75, 0.95, Math.abs(n))); if (e < 0 && e > -0.03) shade *= 1.05; }
        const i = (y * W + x) * 4;
        for (let j = 0; j < 3; j++) px[i + j] = col[j] * shade + 255 * spec * 0.62 + [120, 165, 190][j] * rim;
        px[i + 3] = 255 * cover;
      }
    }
    lg.putImageData(img, 0, 0); g.drawImage(layer, 0, 0);
    if (k.knobs) { for (let i = 0; i < 8; i++) { const u = 0.2 + i * 0.053, [x, y] = at(u, profile(k.body, u, 1)); const d = g.createRadialGradient(x + 1, y - 3, 1, x, y, 7); d.addColorStop(0, '#c9d8cc'); d.addColorStop(1, '#58807f'); g.fillStyle = d; g.beginPath(); g.ellipse(x, y, 7, 6, 0, 0, 7); g.fill(); } }
    if (k.side) fin(g, k.side, true);
    // mouth, eye and, for the seal, nose and whiskers
    g.lineCap = 'round'; g.strokeStyle = 'rgba(18, 28, 36, 0.62)'; g.lineWidth = 2;
    const mouth = { herring: [[0.0, 0.006], [0.022, 0.017], [0.044, 0.016]], mackerel: [[0.0, 0.004], [0.034, 0.013], [0.066, 0.011]], salmon: [[0.0, 0.004], [0.04, 0.018], [0.082, 0.015]], lumpfish: [[0.0, 0.0], [0.022, 0.018], [0.05, 0.012]], seal: [[0.004, 0.024], [0.03, 0.034], [0.056, 0.022]] }[id].map((p) => at(...p));
    g.beginPath(); g.moveTo(...mouth[0]); g.quadraticCurveTo(...mouth[1], ...mouth[2]); g.stroke();
    const [ex, ey] = at(k.eye[0], k.eye[1]), er = k.eye[2] * S;
    if (id !== 'seal') { const iris = g.createRadialGradient(ex, ey, er * 0.4, ex, ey, er); iris.addColorStop(0, id === 'lumpfish' ? '#b9a25c' : '#e9e6cf'); iris.addColorStop(1, id === 'lumpfish' ? '#6b6a45' : '#8f9c9c'); g.fillStyle = iris; g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill(); g.strokeStyle = 'rgba(20, 32, 40, 0.55)'; g.lineWidth = 1.4; g.stroke(); }
    g.fillStyle = '#0a1116'; g.beginPath(); g.arc(ex, ey, er * (id === 'seal' ? 1 : 0.6), 0, 7); g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.92)'; g.beginPath(); g.arc(ex + er * 0.26, ey - er * 0.32, er * 0.2, 0, 7); g.fill();
    if (id === 'seal') {
      g.fillStyle = '#20272c'; g.beginPath(); g.ellipse(...at(0.006, 0.003), 5, 4, 0.4, 0, 7); g.fill();
      g.strokeStyle = 'rgba(238, 236, 226, 0.8)'; g.lineWidth = 1.1;
      for (let i = 0; i < 6; i++) { const [x, y] = at(0.026 + (i % 3) * 0.006, 0.014 + i * 0.0032); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 9, y + 3 + i * 1.6, x - 24 + i, y + 5 + i * 3.2); g.stroke(); }
    }
    return (drawn[id] = c);
  }

  // Swimming: a fish sweeps its tail from side to side, so from the side you see the back half shorten and stretch.
  // The strokes are drawn once, at the size they are shown, and then only copied.
  const FRAMES = 14, made = {};
  function frames(id, size, ratio = 1) {
    const key = `${id} ${size} ${ratio}`; if (made[key]) return made[key];
    const src = sprite(id), scale = size * ratio / S, w = Math.ceil(W * scale) + 4, h = Math.ceil(H * scale) + 4, list = [];
    // halve it step by step first, or the scales turn to noise
    let small = src; while (small.width * 0.5 > W * scale * 1.05) { const n = document.createElement('canvas'); n.width = small.width >> 1; n.height = small.height >> 1; const q = n.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(small, 0, 0, n.width, n.height); small = n; }
    const f = small.width / W, bend = id === 'lumpfish' ? 0.55 : id === 'seal' ? 0.6 : 0.85, STRIPS = 60;
    for (let i = 0; i < FRAMES; i++) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      let x = X0 + (W - X0), away = 0; const phase = i / FRAMES * Math.PI * 2;
      for (let j = 0; j < STRIPS; j++) {
        const u = j / STRIPS, sw = W / STRIPS, a = bend * step(0.15, 1, u) * Math.cos(phase - u * 5), dx = sw * Math.cos(a), near = 1 + away * 0.0012;
        x -= dx; away += sw * Math.sin(a);
        g.drawImage(small, (W - (j + 1) * sw) * f, 0, sw * f, small.height, x * scale + 2, 2 + CY * scale * (1 - near), dx * scale + 0.7, H * scale * near);
      }
      list.push(c);
    }
    return (made[key] = { list, w: w / ratio, h: h / ratio, cx: ((X0 - 0.45 * S) * scale + 2) / ratio, cy: (CY * scale + 2) / ratio });
  }

  // the same animals as plain outlines, for drawings in other styles
  function paths(id) {
    const k = KINDS[id], end = k.body[k.body.length - 1], P = (pts, close) => { const p = new Path2D(); pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...at(...q))); if (close) p.closePath(); return p; };
    const curve = (pts) => { const p = new Path2D(); outline(Object.assign(p, { beginPath() {} }), pts); return p; };
    const us = Array.from({ length: 61 }, (_, i) => i / 60 * end[0]);
    const body = P([...us.map((u) => [u, profile(k.body, u, 1)]), ...us.reverse().map((u) => [u, profile(k.body, u, 2)])], true);
    const tails = k.tail ? [-1, 1].map((s) => { const p = new Path2D(), u = end[0] - 0.012, r = (s < 0 ? end[1] : end[2]) * 0.92, t = k.tail; p.moveTo(...at(u, 0)); p.lineTo(...at(u, r)); p.bezierCurveTo(...at(u + 0.03, r * 1.5), ...at(0.95, s * t.spread * 0.8), ...at(1, s * t.spread)); p.bezierCurveTo(...at(1, s * t.spread * 0.75), ...at(t.fork + 0.012, s * t.spread * 0.35), ...at(t.fork, 0)); p.closePath(); return p; }) : [];
    const inside = (u, v) => { const a = profile(k.body, u, 1), b = profile(k.body, u, 2); return [u, a + (b - a) * v]; };
    const dots = [], lines = [];
    if (id === 'mackerel') for (let u = 0.24; u < 0.84; u += 0.038) lines.push(P([0.03, 0.14, 0.25, 0.36, 0.46].map((v, i) => { const q = inside(u, v); q[0] += (i % 2 ? 0.012 : 0); return q; })));
    if (id === 'herring') for (let u = 0.25; u < 0.8; u += 0.05) for (const v of [0.34, 0.5, 0.66]) { const [x, y] = at(...inside(u + (v === 0.5 ? 0.025 : 0), v)), p = new Path2D(); p.arc(x + 4, y, 8 - u * 4, 2, 4.3); lines.push(p); }
    if (id === 'salmon') for (let i = 0; i < 15; i++) dots.push([...at(...inside(0.1 + i * 0.049, 0.12 + 0.26 * hash(i, 3))), 4]);
    if (id === 'seal') for (let i = 0; i < 46; i++) dots.push([...at(...inside(0.14 + 0.68 * hash(i, 1), 0.1 + 0.72 * hash(i, 2))), 3 + 4 * hash(i, 5)]);
    if (id === 'lumpfish') for (const [v, a, b, n] of [[0.02, 0.18, 0.6, 8], [0.26, 0.3, 0.66, 7], [0.52, 0.46, 0.76, 6], [0.78, 0.32, 0.68, 7]]) for (let i = 0; i < n; i++) dots.push([...at(...inside(a + (b - a) * i / (n - 1), v)), 6]);
    let gill = null; if (k.gill) gill = P(Array.from({ length: 9 }, (_, i) => { const v = 0.12 + i * 0.095, q = inside(k.gill, v); q[0] += 0.02 * Math.cos((v * 2 - 1) * 1.4) - 0.012; return q; }));
    const m = { herring: [0.044, 0.016], mackerel: [0.066, 0.011], salmon: [0.082, 0.015], lumpfish: [0.05, 0.012], seal: [0.056, 0.022] }[id];
    return { body, tails, fins: k.fins.map((f) => curve(f.p)), side: curve(k.side.p), gill, mouth: P([[0.002, id === 'seal' ? 0.024 : 0.005], [m[0] / 2, m[1] + 0.004], m]), eye: [...at(k.eye[0], k.eye[1]), k.eye[2] * S], dots, lines };
  }

  globalThis.OrcaPrey = {
    paths, width: W, height: H,
    kinds: Object.keys(KINDS), size: (id) => (KINDS[id] || KINDS.herring).size, sprite,
    // beat: how far through its tail strokes, in turns
    draw(g, id, beat, ratio, size) {
      const f = frames(KINDS[id] ? id : 'herring', size || this.size(id), ratio), i = Math.floor((beat - Math.floor(beat)) * FRAMES) % FRAMES;
      g.drawImage(f.list[i], -f.cx, -f.cy, f.w, f.h);
    },
    // for the logbook: the whole animal, or only its outline while she has not met one yet
    portrait(id, known) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(sprite(id), 0, 0);
      if (!known) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#2a4a60'; g.fillRect(0, 0, W, H); }
      return c;
    }
  };
})();

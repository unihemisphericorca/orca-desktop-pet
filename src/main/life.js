// What she notices by herself: new windows, a slow pointer, full-screen apps, and when a fish swims by.
// Only the places and sizes of windows are used here, never their names, words or pictures.

const OVERLAYS = /^(?:Window Server|Dock|WindowManager|Control Cent(?:er|re)|Notification Cent(?:er|re)|Screenshot|loginwindow|SystemUIServer|Orca Pet)$/i;
const SHOWS = /Keynote|PowerPoint|zoom|Teams|VLC|IINA|QuickTime/i;       // their full-screen pictures lie above ordinary windows

// is an app using this whole screen, menu bar included?
function fills(list, bounds) {
  const near = (a, b) => Math.abs(a - b) <= 1;
  return list.some((w) => !OVERLAYS.test(w.owner) && (w.layer === 0 || (w.layer > 0 && SHOWS.test(w.owner)))
    && near(w.x, bounds.x) && near(w.y, bounds.y) && near(w.w, bounds.width) && near(w.h, bounds.height));
}

// Which window has just opened? Another desktop sliding in brings many at once: that is not news.
class Openings {
  constructor() { this.known = new Set(); this.last = null; }
  look(list) {
    const wins = list.filter((w) => w.layer === 0 && !OVERLAYS.test(w.owner) && w.w >= 240 && w.h >= 140);
    const now = new Set(wins.map((w) => w.id));
    const fresh = wins.filter((w) => !this.known.has(w.id));
    const before = this.last;
    if (this.known.size > 3000) this.known = new Set();
    for (const id of now) this.known.add(id);
    this.last = now;
    if (!before || !fresh.length || fresh.length > 1) return null;
    const stayed = [...before].filter((id) => now.has(id)).length;
    if (before.size && stayed < before.size * 0.6) return null;
    return fresh[0];
  }
}

// A pointer that creeps along near her, like something worth hunting.
const SLOW = 14, QUICK = 130, NEAR = 460, CREEP_MS = 1600;
class Creep {
  constructor() { this.clear(); }
  clear() { this.at = null; this.since = 0; this.speed = 0; }
  // p: the pointer, body: her rectangle, both on the same window. True once, when it has crept long enough
  move(p, body, ms) {
    const was = this.at;
    this.at = { x: p.x, y: p.y, ms };
    if (!was || !body || ms <= was.ms || ms - was.ms > 400) { this.since = 0; this.speed = 0; return false; }
    const v = Math.hypot(p.x - was.x, p.y - was.y) / (ms - was.ms) * 1000;
    this.speed += (v - this.speed) * Math.min(1, (ms - was.ms) / 300);         // smoothed: a slow hand moves in tiny steps
    const dx = p.x - (body.x + body.w / 2), dy = p.y - (body.y + body.h / 2), far = Math.hypot(dx, dy);
    const over = Math.abs(dx) < body.w / 2 + 12 && Math.abs(dy) < body.h / 2 + 12;       // on her: you want to click or stroke her
    if (over || far > NEAR || this.speed < SLOW || this.speed > QUICK) { this.since = 0; return false; }
    if (!this.since) this.since = ms;
    if (ms - this.since < CREEP_MS) return false;
    this.since = 0;
    return true;
  }
}

// ---- prey: what wild orcas really eat along the coast of Norway, and when (sources: docs/REAL-ORCAS.md)
// often: how likely each is, by month where the studies show a season. points: how much it counts toward the next treasure
const PREY = [
  { id: 'herring', name: 'Herring', often: 55, season: { 10: 75, 11: 75, 12: 75, 1: 75 }, points: 1, rarity: 'common' },
  { id: 'mackerel', name: 'Mackerel', often: 9, season: { 7: 40, 8: 40, 9: 30 }, points: 2, rarity: 'late summer' },
  { id: 'lumpfish', name: 'Lumpfish', often: 6, season: { 3: 50, 4: 50 }, points: 2, rarity: 'spring' },
  { id: 'salmon', name: 'Salmon', often: 7, season: {}, points: 3, rarity: 'uncommon' },
  { id: 'seal', name: 'Harbour seal', often: 3, season: { 6: 5, 7: 5 }, points: 8, rarity: 'very rare' }
];
// the longer you have been together today, the better the chance of something out of the ordinary (up to three times, after four hours)
function choosePrey(minutes, r = Math.random(), month = new Date().getMonth() + 1) {
  const luck = 1 + Math.min(2, minutes / 120);
  const w = PREY.map((f) => f.season[month] || f.often * (f.id === 'herring' ? 1 : luck));
  let left = r * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < PREY.length; i++) { left -= w[i]; if (left < 0) return PREY[i].id; }
  return PREY[0].id;
}
// Counts only time you are really there. Every 10 to 20 minutes of that, something to hunt.
class Visits {
  constructor(rand = Math.random) { this.rand = rand; this.next(); }
  next() { this.left = (10 + this.rand() * 10) * 60; }
  // seconds spent together; free: she has nothing else to do. True when a fish should come now
  pass(seconds, free) { this.left -= seconds; return this.left <= 0 && free; }
  later() { this.left = 60; }                               // she was busy: try again in a minute
}

module.exports = { fills, Openings, Creep, Visits, PREY, choosePrey };

// Her logbook: the days you spent together, what she caught and what she found. One small file on this Mac.
// It holds counts and dates only: nothing you said, read or had on your screen.
const fs = require('fs');
const path = require('path');
const { PREY } = require('./life');

const SHAPES = ['Scallop shell', 'Spiral shell', 'Sea glass', 'Starfish', 'Sand dollar', 'Coral branch', 'Pearl'];
const SETS = ['Natural', 'Silver', 'Golden', 'Opal', 'Moonlit'];
const LEGENDS = ['salmonhat', 'kelp', 'rub', 'wave', 'gift'];       // rare moves, each one recorded in wild orcas
const HABITS = ['talks', 'reads', 'startles', 'hunts', 'strokes', 'night'];
const need = (level) => Math.min(15, 5 + level);            // points for the next treasure: a little more each time
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const number = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

class Logbook {
  constructor(dir, log = () => {}, now = Date.now) {
    this.file = path.join(dir, 'logbook.json'); this.log = log; this.now = now; this.dirty = false;
    this.data = { since: dayOf(now()), days: {}, fish: {}, points: 0, eaten: {}, treasures: [], habits: {}, legends: {} };
    let raw = null;
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch (_) { return; }       // none yet
    try { this.take(JSON.parse(raw)); } catch (_) {          // damaged: kept aside, never written over
      try { fs.renameSync(this.file, `${this.file}.damaged-${now()}`); } catch (_e) { /* stays where it is */ }
      log('logbook: could not be read, kept aside');
    }
  }
  take(d) {
    if (!d || typeof d !== 'object') throw new Error('not a logbook');
    if (/^\d{4}-\d\d-\d\d$/.test(d.since)) this.data.since = d.since;
    for (const [k, v] of Object.entries(d.days || {})) if (/^\d{4}-\d\d-\d\d$/.test(k)) this.data.days[k] = { s: number(v.s), fish: number(v.fish) };
    for (const f of PREY) {
      const v = (d.fish || {})[f.id];
      if (v && number(v.n)) this.data.fish[f.id] = { n: number(v.n), first: String(v.first || '').slice(0, 10) };
      if (number((d.eaten || {})[f.id])) this.data.eaten[f.id] = d.eaten[f.id];
    }
    for (const h of HABITS) if (number((d.habits || {})[h])) this.data.habits[h] = d.habits[h];
    for (const l of LEGENDS) { const v = (d.legends || {})[l]; if (v && number(v.n)) this.data.legends[l] = { n: number(v.n), first: String(v.first || '').slice(0, 10) }; }
    this.data.points = number(d.points);
    this.data.treasures = (Array.isArray(d.treasures) ? d.treasures : []).map((t, n) => ({ n, day: String(t.day || '').slice(0, 10), tint: PREY.some((f) => f.id === t.tint) ? t.tint : 'herring' }));
  }
  today() { const k = dayOf(this.now()); return this.data.days[k] || (this.data.days[k] = { s: 0, fish: 0 }); }
  minutesToday() { return this.today().s / 60; }

  together(seconds) {
    this.today().s += seconds;
    const h = new Date(this.now()).getHours();
    if (h >= 22 || h < 6) this.habit('night', seconds);
    this.dirty = true;
  }
  habit(name, by = 1) { if (HABITS.includes(name)) { this.data.habits[name] = number(this.data.habits[name]) + by; this.dirty = true; } }

  // a legendary move, seen by you. True the first time
  legend(id) {
    if (!LEGENDS.includes(id)) return false;
    const had = this.data.legends[id];
    this.data.legends[id] = { n: (had ? had.n : 0) + 1, first: had ? had.first : dayOf(this.now()) };
    this.dirty = true; this.save();
    return !had;
  }
  // one more in her belly. Returns { first, treasure } when either is news
  caught(id) {
    const f = PREY.find((x) => x.id === id);
    if (!f) return null;
    const d = this.data, had = d.fish[id];
    d.fish[id] = { n: (had ? had.n : 0) + 1, first: had ? had.first : dayOf(this.now()) };
    this.today().fish++;
    d.eaten[id] = number(d.eaten[id]) + f.points;
    d.points += f.points;
    let treasure = null;
    if (d.points >= need(d.treasures.length)) {
      d.points -= need(d.treasures.length);
      const tint = Object.entries(d.eaten).sort((a, b) => b[1] - a[1])[0][0];      // coloured by what she ate most of since the last one
      d.treasures.push({ n: d.treasures.length, day: dayOf(this.now()), tint });
      d.eaten = {};
      treasure = this.describe(d.treasures[d.treasures.length - 1]);
    }
    this.dirty = true; this.save();
    return { name: f.name, first: !had, treasure };
  }
  describe(t) {
    const set = Math.floor(t.n / SHAPES.length), shape = SHAPES[t.n % SHAPES.length];
    return { ...t, shape: t.n % SHAPES.length, set: Math.min(set, SETS.length - 1), name: `${SETS[Math.min(set, SETS.length - 1)]} ${shape.toLowerCase()}` };
  }

  // what she is like with you, from what has really happened
  nature() {
    const h = this.data.habits, s = Object.values(this.data.days).reduce((n, d) => n + d.s, 0), hours = s / 3600;
    if (hours < 2) return ['Still getting to know you'];
    const out = [];
    if (number(h.night) / s > 0.4) out.push('A night owl, like you');
    const rate = (k) => number(h[k]) / hours;
    if (rate('startles') > 1.5) out.push('Easily startled');
    if (rate('hunts') > 0.8) out.push('Loves stalking your pointer');
    if (rate('talks') > 2) out.push('Chatty');
    if (rate('reads') > 0.7) out.push('A keen reader');
    if (rate('strokes') > 1) out.push('Likes being picked up');
    if (Object.values(this.data.fish).reduce((n, f) => n + f.n, 0) / hours > 2.5) out.push('A sharp hunter');
    return out.length ? out.slice(0, 3) : ['Calm and easygoing'];
  }
  // the pins, in the order pins.js draws them: seven finds, five legends, six milestones. All worked out from what is already kept
  pins() {
    const d = this.data, days = Object.values(d.days).filter((x) => x.s >= 60).length, caught = Object.values(d.fish).reduce((n, f) => n + f.n, 0), found = d.treasures.map((t) => this.describe(t));
    const finds = SHAPES.map((_, i) => { const mine = found.filter((t) => t.shape === i), best = mine[mine.length - 1]; return { got: !!best, set: best ? best.set : 0, count: mine.length, how: best ? best.name : 'Not found yet' }; });
    const legends = LEGENDS.map((l) => { const v = d.legends[l]; return { got: !!v, count: v ? v.n : 0, how: 'When you see her do it' }; });
    const goal = (now, need, how) => ({ got: now >= need, count: 1, how: now >= need || need === 1 ? how : `${how}: ${Math.floor(now)} so far` });
    return [...finds, ...legends, goal(caught, 1, 'Her first fish'), goal(Object.keys(d.fish).length, PREY.length, 'Catch all five'), goal(caught, 50, 'Catch 50'), goal(days, 7, '7 days with her'), goal(days, 30, '30 days with her'), goal(number(d.habits.night) / 3600, 5, '5 hours at night')].map((p, n) => ({ n, set: 0, ...p }));
  }
  // everything the logbook window shows
  view() {
    const d = this.data;
    return {
      today: dayOf(this.now()), since: d.since, nature: this.nature(),
      days: Object.fromEntries(Object.entries(d.days).map(([k, v]) => [k, { min: Math.round(v.s / 60), fish: v.fish }])),
      fish: PREY.map((f) => ({ id: f.id, rarity: f.rarity, name: d.fish[f.id] ? f.name : '', n: d.fish[f.id] ? d.fish[f.id].n : 0, first: d.fish[f.id] ? d.fish[f.id].first : '' })),
      treasures: d.treasures.map((t) => this.describe(t)), points: d.points, need: need(d.treasures.length), legends: d.legends, pins: this.pins()
    };
  }
  save() {
    if (!this.dirty) return;
    try {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
      this.dirty = false;
    } catch (e) { this.log('logbook: could not save', e.code || 'failed'); }
  }
}

module.exports = { Logbook, LEGENDS, SHAPES, SETS, need, dayOf };

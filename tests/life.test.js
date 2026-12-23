// What she notices, the fish, and her logbook. Plain Node: no app, no sound, no network.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { fills, Openings, Creep, Visits, PREY, choosePrey } = require('../src/main/life');
const { Logbook, need } = require('../src/main/logbook');
const test = global.test;

const screen = { x: 0, y: 0, width: 1792, height: 1120 };
const win = (id, x, y, w, h, more) => ({ id, x, y, w, h, layer: 0, owner: 'App', ...more });

test('full screen: only an app that covers everything, menu bar included', () => {
  assert(fills([win(1, 0, 0, 1792, 1120)], screen));
  assert(!fills([win(1, 0, 31, 1792, 1089)], screen), 'a large ordinary window is not full screen');
  assert(!fills([win(1, 1792, 0, 1792, 1120)], screen), 'the other screen does not count');
  assert(!fills([win(1, 0, 0, 1792, 1120, { owner: 'Dock' })], screen));
  assert(!fills([win(1, 0, 0, 1792, 1120, { layer: 101, owner: 'Shade' })], screen), 'a dimming overlay is not an app');
  assert(fills([win(1, 0, 0, 1792, 1120, { layer: 101, owner: 'Keynote' })], screen));
});
test('new windows: one at a time, never a whole desktop sliding in', () => {
  const o = new Openings(), a = [win(1, 0, 0, 800, 600), win(2, 50, 50, 800, 600), win(3, 90, 50, 800, 600)];
  assert.equal(o.look(a), null, 'what is open at the start is not news');
  assert.equal(o.look([...a, win(4, 0, 0, 500, 400)]).id, 4);
  assert.equal(o.look([...a, win(4, 0, 0, 500, 400)]), null);
  assert.equal(o.look(a), null); assert.equal(o.look([...a, win(4, 0, 0, 500, 400)]), null, 'brought back is not new');
  assert.equal(o.look([win(9, 0, 0, 800, 600)]), null, 'another desktop');
  assert.equal(o.look([win(9, 0, 0, 800, 600), win(10, 0, 0, 90, 40)]), null, 'a tooltip');
});
test('the pointer: creeping near her counts, everyday moving does not', () => {
  const body = { x: 800, y: 500, w: 200, h: 90 };
  const run = (at) => { const c = new Creep(); let n = 0; for (let ms = 0; ms < 6000; ms += 60) if (c.move(at(ms), body, ms)) n++; return n; };
  assert(run((ms) => ({ x: 600 + ms * 0.03, y: 480 })) >= 1, 'slow and near');
  assert.equal(run(() => ({ x: 600, y: 480 })), 0, 'still');
  assert.equal(run((ms) => ({ x: 600 + (ms * 0.6) % 400, y: 480 })), 0, 'quick');
  assert.equal(run((ms) => ({ x: 20 + ms * 0.03, y: 40 })), 0, 'far away');
  assert.equal(run((ms) => ({ x: 860 + ms * 0.015, y: 540 })), 0, 'on her: you want to click her');
});
test('fish come after 10 to 20 minutes together, and wait while she is busy', () => {
  for (const r of [0, 0.5, 0.999]) {
    const v = new Visits(() => r); let s = 0;
    while (!v.pass(5, true)) s += 5;
    assert(s >= 590 && s <= 1200, String(s));
    assert.equal(v.pass(5, false), false); assert.equal(v.pass(5, true), true);
    v.later(); assert.equal(v.pass(5, true), false);
  }
});
test('what she hunts follows the Norwegian year', () => {
  const share = (month, min = 0) => { const n = {}; for (let i = 0; i < 20000; i++) { const f = choosePrey(min, i / 20000, month); n[f] = (n[f] || 0) + 1 / 200; } return n; };
  for (let m = 1; m <= 12; m++) {
    const s = share(m);
    assert.equal(Object.keys(s).length, PREY.length);
    assert(s.herring >= 35, `herring stays her main food (${m}: ${s.herring})`); assert(s.seal < 7, 'seals stay rare');
  }
  assert(share(4).lumpfish > 5 * share(11).lumpfish); assert(share(8).mackerel > 3 * share(12).mackerel); assert(share(12).herring > share(4).herring);
  assert(share(12, 300).seal > 1.8 * share(12).seal, 'a long day brings more luck');
});
test('the logbook counts, finds treasures, and survives a restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-log-'));
  try {
    let now = new Date(2026, 11, 23, 23, 50).getTime();
    let b = new Logbook(dir, () => {}, () => now);
    b.together(300); now += 20 * 60000; b.together(300);
    assert.deepEqual(Object.keys(b.data.days), ['2026-12-23', '2026-12-24'], 'midnight starts a new day');
    assert.equal(b.caught('herring').first, true); assert.equal(b.caught('herring').first, false);
    assert.equal(b.caught('unicorn'), null);
    let t = null; for (let i = 0; i < 5 && !t; i++) t = b.caught('salmon').treasure;
    assert.equal(t.name, 'Natural scallop shell'); assert.equal(t.tint, 'salmon');
    let pins = b.view().pins; assert.equal(pins.length, 18, 'one for each pin drawn in pins.js');
    assert(pins[0].got && !pins[1].got && pins[12].got && !pins[13].got && !pins[14].got && !pins[15].got, 'only what really happened is earned');
    assert(!pins[7].got); b.legend('salmonhat'); assert(b.view().pins[7].got); assert(/so far/.test(pins[14].how));
    const before = b.view(); b = new Logbook(dir, () => {}, () => now);
    assert.deepEqual(b.view(), before);
    for (let i = 0; i < 400; i++) b.caught('seal');
    const v = b.view();
    assert(v.treasures.length > 35 && v.points < v.need && v.treasures.every((x) => !/undefined/.test(x.name)));
    assert.equal(need(0), 5); assert.equal(need(500), 15);
    fs.writeFileSync(path.join(dir, 'logbook.json'), '{"days": broken');
    assert.equal(new Logbook(dir, () => {}, () => now).view().treasures.length, 0);
    assert(fs.readdirSync(dir).some((f) => /damaged/.test(f)), 'a damaged logbook is kept aside');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

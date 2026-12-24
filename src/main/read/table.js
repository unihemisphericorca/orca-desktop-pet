// Tables, said so you can follow them without seeing them: first the columns, then row by row, every value with the name
// of its column. "Durian. Price: $2,010. Change: minus 5%." Nothing is guessed at: a cell without words is said to be blank.
const { sentences } = require('./pick');

const NOTHING = /^[\s\-–—―.…]*$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BIG = { K: 'thousand', M: 'million', B: 'billion' };
const YES = /^[✓✔☑✅🗸]\uFE0F?$/u, NO = /^[✗✘✕✖❌☒]\uFE0F?$/u;

// amounts of money in full: "$2,010" is no year, and "$1.50" is one dollar and fifty cents
const COIN = { $: ['dollar', 'cents'], US$: ['US dollar', 'cents'], S$: ['Singapore dollar', 'cents'], '£': ['pound', 'pence'], '€': ['euro', 'cents'], RM: ['ringgit', 'sen'], '¥': ['yen', ''] };
function money(_m, a, coin, b, n, dec, big) {
  const [one, small] = COIN[coin.toUpperCase()], sign = /[-−]/.test(a + b) ? 'minus ' : a === '+' ? 'plus ' : '', w = +n.replace(/,/g, '');
  const name = w === 1 && !big ? one : one + (/ringgit|yen/.test(one) ? '' : 's'), size = (big || '').trim();
  const whole = !size && w >= 1100 && w < 2100 ? `${Math.floor(w / 1000)} thousand${w % 1000 ? ' ' + (w % 1000) : ''}` : n;
  if (size) return `${sign}${n}${dec ? '.' + dec : ''} ${BIG[size.toUpperCase()] || size} ${name}`;
  if (dec && dec.length === 2 && small) return sign + (+dec ? (w ? `${whole} ${name} and ` : '') + `${+dec} ${small}` : `${whole} ${name}`);
  return `${sign}${whole}${dec ? '.' + dec : ''} ${name}`;
}

// what one cell says, with the signs that would otherwise be skipped written out: her voice drops a lone tick or minus
function value(text) {
  let t = String(text || '').replace(/\s*\n\s*/g, ', ').replace(/([.,;:!?]),/g, '$1').replace(/\s+/g, ' ').trim();
  if (YES.test(t)) return 'yes';
  if (NO.test(t)) return 'no';
  if (NOTHING.test(t)) return '';
  t = t.replace(/^([+-]?[$£€])[oO](?=$|\.)/, '$10');              // a zero in a picture, seen as a letter
  const stars = /^([★⭐]+)([☆]*)$/u.exec(t);
  if (stars) { const n = [...stars[1]].length, all = n + [...stars[2]].length; return all > n ? `${n} out of ${all} stars` : `${n} star${n > 1 ? 's' : ''}`; }
  t = t.replace(/[−‒]/g, '-').replace(/[✓✔☑✅✗✘✕✖❌☒]\uFE0F?/gu, ' ')
    .replace(/^\((?=[$£€]|\d{1,3},\d{3})([$£€]?[\d,.]+)\)$/, '-$1').replace(/^\(([\d.,]+%?)\)$/, 'in brackets, $1')      // accounts write a loss in brackets
    .replace(/(US\$|S\$|\bRM|[$£€¥])\s?(\d[\d,.]*)\s?[-–]\s?\1?\s?(?=\d)/g, '$2 to $1').replace(/\s?\/\s?(?=(?:month|mo|year|yr|week|day|hour|hr|user|person|seat|kg|km)\b)/gi, ' per ')
    .replace(/(^|[^\w])([-+]?)\s?(US\$|S\$|RM|[$£€¥])\s?(-?)(\d[\d,]*)(?:\.(\d+))?(?![\d.,]*\d|\s?[-–]\s?\d)(\s?(?:[KMBkmb]\b|million\b|billion\b|thousand\b|trillion\b))?/g, (m, pre, ...x) => pre + money(m, ...x))
    .replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m, y, mo, d) => (MONTHS[mo - 1] && +d > 0 && +d < 32 ? `${+d} ${MONTHS[mo - 1]} ${y}` : m))
    .replace(/(^|[\s(,:/])[-–](?=[$£€]?\.?\d)/g, '$1minus ')
    .replace(/(^|[^\d])\.(?=\d)/g, '$10.')
    .replace(/(\d)\s?\^\s?([-−]?\d+)/g, (_m, a, p) => `${a} to the power of ${p.replace(/^[-−]/, 'minus ')}`)
    .replace(/\b(mm|cm|km|m|ft|in)\s?(?:\^\s?2|²)(?!\d)/g, '$1 squared').replace(/\b(mm|cm|km|m|ft|in)\s?(?:\^\s?3|³)(?!\d)/g, '$1 cubed').replace(/\^\S+/g, '')
    .replace(/(\d)([KMB])(?![\p{L}\d])/gu, (_m, d, b) => `${d} ${BIG[b]}`)
    .replace(/(^|[^\d,.$£€])(1(?=,[1-9])|2(?=,0)),(\d{3})(?![\d,])/g, (_m, a, n, r) => `${a}${n} thousand${+r ? ' ' + +r : ''}`)       // 2,010 is a number here, not the year 2010
    .replace(/(\d)\s?[x×]\s?(?=\d)/g, '$1 by ').replace(/(\d)\s?×/g, '$1 times')
    .replace(/(\d)\/(?=\d)/g, '$1 slash ')
    .replace(/<=|≤/g, ' at most ').replace(/>=|≥/g, ' at least ').replace(/<(?=\s?[$£€\d])/g, ' less than ').replace(/>(?=\s?[$£€\d])/g, ' more than ')
    .replace(/[~≈](?=\s?[$£€\d])/g, ' about ').replace(/±/g, ' plus or minus ')
    .replace(/[↑▲⬆]\uFE0F?/gu, ' up ').replace(/[↓▼⬇]\uFE0F?/gu, ' down ').replace(/\s*(?:→|➔|⇒)\s*/g, ' to ');
  return t.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim().replace(/[.,;:]+$/, '');
}
const label = (t) => value(String(t || '').replace(/[\u2191\u2193\u25B2\u25BC\u2195\u21C5]/g, ' '));       // the little sorting arrows are no part of a name
const numeric = (t) => /\d/.test(t) && (t.match(/\p{L}/gu) || []).length <= Math.max(3, t.length * 0.4);
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const letters = (t) => String(t).replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

// rows: [[{ t, c column, s columns wide, d rows deep, h 1 column heading, 2 row heading, b bold }]]
// Returns { intro, rows: [parts to say, or null for a heading row], end } or null when it is no table
// none: what to say for an empty place. In a picture it is only what she did not see
// titled: it has a caption, so its first row of words is taken for headings
function tell(rows, caption = '', none = 'blank', titled = false) {
  // merged cells count for every place they cover
  const grid = rows.map(() => []);
  rows.forEach((r, n) => { let at = 0; for (const x of r) {
    let c = x.c; if (c === undefined) { while (grid[n][at]) at++; c = at; }
    const s = x.s || 1, cell = { ...x, c, s, t: String(x.t || '').trim() };
    for (let k = 0; k < (x.d || 1) && n + k < rows.length; k++) for (let j = c; j < c + s; j++) if (!grid[n + k][j]) grid[n + k][j] = cell;
    at = c + s;
  } });
  const wide = Math.max(0, ...grid.map((r) => r.length)), used = [];
  for (let c = 0; c < wide; c++) if (grid.some((r) => r[c] && r[c].t)) used.push(c);
  if (used.length < 2 || rows.length < 2) return null;
  const own = (r) => [...new Set(r.filter((x) => x && x.t))];                 // each cell once
  const across = (r) => { const o = own(r); return o.length === 1 && o[0].s >= Math.max(2, used.length); };
  const allHead = (r) => { const o = own(r); return o.length > 0 && o.every((x) => x.h === 1); };

  let top = 0;
  while (top < grid.length - 1 && (allHead(grid[top]) || (across(grid[top]) && allHead(grid[top + 1])))) top++;
  if (!top) {                                                // headings are not marked: words over numbers, or bold over plain
    const first = own(grid[0]), rest = grid.slice(1);
    const words = first.length > 1 && used.filter((c) => grid[0][c] && grid[0][c].t).length >= used.length - 1 && first.every((x) => !numeric(x.t) && x.t.length < 60);
    const numbers = used.slice(1).some((c) => { const v = rest.map((r) => r[c] && r[c].t).filter(Boolean); return v.length && v.filter((t) => numeric(t) || YES.test(t) || NO.test(t)).length >= v.length * 0.6; });
    const bold = first.every((x) => x.b) && !rest.every((r) => own(r).every((x) => x.b));
    const fresh = titled && !rest.some((r) => own(r).some((x) => first.some((y) => letters(y.t) === letters(x.t))));
    if (words && (numbers || bold || fresh)) {
      top = 1;                                               // a second line of headings: nothing beside it, and only words
      while (top < grid.length - 2 && !(grid[top][used[0]] || {}).t && own(grid[top]).every((x) => !numeric(x.t) && x.t.split(/\s+/).length < 5)) top++;
    }
  }
  let names = [];
  const name = (from, to) => { names = []; for (const c of used) names[c] = [...new Set(grid.slice(from, to).filter((r) => !across(r)).map((r) => r[c] && label(r[c].t)).filter(Boolean))].join(' '); };
  name(0, top);
  const title = label(caption || (grid.slice(0, top).filter(across).map((r) => own(r)[0].t)[0] || ''));
  const count = grid.slice(top).filter((r) => own(r).length && !across(r) && !allHead(r)).length;
  const known = used.map((c) => names[c]).filter(Boolean);
  const intro = `${title ? `${/^table\b/i.test(title) ? '' : 'Table: '}${title}. It has` : 'A table with'} ${count} row${count === 1 ? '' : 's'}${known.length ? ` and ${used.length} columns: ${list([...new Set(known)])}` : ` and ${used.length} columns`}.`;

  const out = grid.map((r, n) => {
    if (n < top) return null;
    const cells = own(r);
    if (!cells.length) return null;
    if (across(r)) return [`${value(cells[0].t)}:`];         // a line across the table names the rows under it
    if (allHead(r) && cells.length > 1) {                    // the headings again, or new ones halfway
      const was = names.join('|'); name(n, n + 1);
      return names.join('|') === was ? null : [`Now the columns are ${list(used.map((c) => names[c]).filter(Boolean))}.`];
    }
    const first = used[0], lead = r[first], said = lead ? value(lead.t) : '';
    const done = new Set(lead ? [lead] : []), all = [], blank = [];
    for (const c of used.slice(1)) {
      const x = r[c];
      if (x && done.has(x)) continue;
      if (x) done.add(x);
      const v = x ? value(x.t) : '';
      let of = names[c] || '';
      if (x && x.s > 1) { const z = used.filter((k) => k >= x.c && k < x.c + x.s).map((k) => names[k]).filter(Boolean); if (z.length > 1) of = `${z[0]} to ${z[z.length - 1]}`; }
      if (!v) blank.push(of || `column ${used.indexOf(c) + 1}`);
      all.push({ of: v ? of : of || `Column ${used.indexOf(c) + 1}`, v });
    }
    // one or two blanks are said in their place, more of them together at the end
    const few = blank.length < 3 && blank.length < all.length, full = all.filter((x) => few || x.v).map((x) => ({ ...x, v: x.v || none }));
    const end = few ? [] : blank.length === all.length ? [`The rest: ${none}.`] : [`${none[0].toUpperCase() + none.slice(1)}: ${list(blank)}.`];
    const index = /^(?:#|no\.?|nr\.?|number|rank|pos\.?|position)$/i.test((names[first] || '').trim()) || !names[first];
    const who = said ? (/^\d{1,4}$/.test(said) ? (index ? `Number ${said}` : `${names[first]} ${said}`) : said) : `Row ${n - top + 1}`;
    if (!known.length) return pack([used.length === 2 && full.length === 1 ? `${who}: ${full[0].v}.` : `${[who, ...full.map((x) => x.v)].join(', ')}.`]);
    if (used.length === 2 && full.length === 1) return pack([`${who}: ${full[0].v}.`]);
    return pack([`${who}.`, ...full.map((x) => (x.of ? `${x.of}: ${x.v}.` : `${x.v}.`)), ...end]);
  });
  return { intro, rows: out, end: 'That is the end of the table.' };
}
// a wide row is said in a few breaths, cut between cells and never inside a value
function pack(bits, max = 150) {
  const out = [];
  for (const b of bits.flatMap((x) => (x.length > 230 ? sentences(x) : [x]))) { const l = out.length - 1; if (l >= 0 && out[l].length + b.length < max) out[l] += ' ' + b; else out.push(b); }
  return out;
}

// the rows of a window's tables, as the helper sent them: works out what each says, before anything is left out of the page
function prepare(page) {
  const by = new Map();
  for (const b of page.blocks || []) if (b.k === 'tr' && b.cells) by.set(b.tb, (by.get(b.tb) || []).concat(b));
  for (const [id, rows] of by) {
    const told = tell(rows.map((b) => b.cells), rows[0].cap);
    rows.forEach((b, n) => { b.row = told ? { table: id, intro: told.intro, parts: told.rows[n], end: told.end } : { table: 0, parts: [b.t] }; });
  }
  return page;
}
// rows among the blocks to read become sentences. The columns are named before the first one, wherever she begins
function expand(blocks) {
  const out = [];
  blocks.forEach((b, n) => {
    if (b.kind !== 'tr' || !b.row) { out.push(b); return; }
    const { table, intro, parts, end } = b.row, was = blocks[n - 1], next = blocks[n + 1];
    if (table && !(was && was.row && was.row.table === table)) out.push(line({ ...b, kind: 'p' }, [intro], table, ''));
    if (parts) out.push(line(b, parts, table, b.text));
    if (table && next && !(next.row && next.row.table === table)) out.push(line({ ...b, kind: 'p' }, [end], table, ''));
  });
  return out;
}
const line = (b, parts, table, find) => ({ i: b.i === undefined ? -1 : b.i, kind: b.kind === 'p' ? 'p' : 'li', l: 0, text: parts.join(' '), parts, table, find, again: true, ...(b.page ? { page: b.page, spots: b.spots } : {}) });

let made = 1e6;                      // numbers for tables that do not come from a window
// a whole table from a file or a picture, as blocks ready to say. at(n): the place of row n on its page
function blocksOf(rows, caption = '', at = () => ({}), none = 'blank', titled = !!caption) {
  const told = tell(rows, caption, none, titled);
  if (!told) return null;
  const table = ++made;
  return rows.map((r, n) => ({ i: -1, kind: 'tr', l: 0, text: r.map((x) => x.t).filter(Boolean).join(' '), row: { table, intro: told.intro, parts: told.rows[n], end: told.end }, ...at(n) }));
}

// ---- tables that are only words at places (a PDF, a picture): finds rows and columns by how the words line up.
// items: { t, x, y, w, h }, parts of the page from its top left. Returns [{ rows, items, top, bottom }]
const goesOn = (a, b) => /^[\p{Ll}(]/u.test(b) && a.split(/\s+/).length > 1 && !/[.!?:;]$/.test(a);       // one sentence over two lines
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const wordy = (x) => x.w > 0.28 && x.t.split(/\s+/).length > 7;
function grids(items) {
  const good = items.filter((x) => String(x.t).trim());
  const found = search(good);
  return found.length ? found : search(good.filter((x) => !wordy(x)), good.filter(wordy));      // a table beside a column of writing
}
// a spreadsheet's own letters over its columns
const lettered = (r) => r.x.length > 1 && r.x.every((x, i, a) => /^[A-Z]$/.test(x.t.trim()) && (!i || x.t > a[i - 1].t));
const many = (x) => x.t.split(/\s+/).length;
const writing = (r) => (r.x.length === 1 && r.x[0].w > 0.38 && many(r.x[0]) > 6) || (r.x.some((x) => x.w > 0.45 && many(x) > 6) && r.x.reduce((n, x) => n + many(x), 0) > 9);        // a line of an ordinary paragraph
function search(items, others = []) {
  const rows = [];
  for (const x of items.slice().sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const r = rows[rows.length - 1], c = x.y + x.h / 2;
    if (r && c - r.c < 0.5 * Math.min(x.h, r.h)) r.x.push(x); else rows.push({ x: [x], c, h: x.h, y: x.y });
  }
  for (const r of rows) { r.x.sort((a, b) => a.x - b.x); r.end = Math.max(...r.x.map((x) => x.y + x.h)); r.y = Math.min(...r.x.map((x) => x.y)); }
  const out = [];
  for (let a = 0; a < rows.length;) {
    if (rows[a].x.length < 2 || writing(rows[a])) { a++; continue; }
    let b = a + 1, singles = 0;
    while (b < rows.length && !writing(rows[b]) && rows[b].y - rows[b - 1].end < 2.4 * Math.max(rows[b].h, rows[b - 1].h)) { singles = rows[b].x.length < 2 ? singles + 1 : 0; if (singles > 2) break; b++; }
    while (b > a && rows[b - 1].x.length < 2) b--;           // a line of writing under it is no part of it
    const sheet = lettered(rows[a]), g = b - a >= 2 && columns(rows.slice(sheet ? a + 1 : a, b), others, sheet);
    if (g && sheet) { g.items.push(...rows[a].x); g.top = rows[a].y; }
    if (g) { out.push(g); a = b; } else a++;
  }
  return out;
}
function columns(rows, others, sheet) {
  if (rows.length < 2) return null;
  // the fullest rows show the columns; a heading over two of them would run them together
  const counts = rows.map((r) => r.x.length).sort((a, b) => b - a), most = counts[Math.max(1, Math.ceil(rows.length * 0.2) - 1)] || counts[0], cols = [];
  for (const x of rows.filter((r) => r.x.length >= Math.max(2, most)).flatMap((r) => r.x).sort((a, b) => a.x - b.x)) {
    const c = cols[cols.length - 1];
    if (c && x.x < c.r - 0.002) c.r = Math.max(c.r, x.x + x.w); else cols.push({ x: x.x, r: x.x + x.w });
  }
  if (cols.length < 2) return null;
  let table = rows.map((r) => {
    const cells = [];
    for (const x of r.x) {
      let from = cols.findIndex((c) => x.x < c.r && x.x + x.w > c.x), to = cols.length - 1;
      if (from < 0) from = cols.reduce((n, c, i) => (Math.abs(c.x - x.x) < Math.abs(cols[n].x - x.x) ? i : n), 0);
      while (to > from && !(x.x < cols[to].r && x.x + x.w > cols[to].x)) to--;
      const l = cells[cells.length - 1], bits = x.t.trim().split(/\s+/);
      if (to > from && bits.length === to - from + 1 && bits.every(numeric) && !(l && from < l.c + l.s)) { bits.forEach((t, k) => cells.push({ t, c: from + k, s: 1, b: !!x.b })); continue; }       // numbers so close that they ran together
      if (l && from < l.c + l.s) l.t += ' ' + x.t; else cells.push({ t: x.t, c: from, s: to - from + 1, b: !!x.b });
    }
    return { cells, y: r.y, end: r.end, h: r.h, x: r.x, page: r.x[0].p };
  });
  // words wrapped inside a cell: nothing in the first column, and closer to the row above than rows are to each other
  const gaps = table.slice(1).map((r, n) => ({ r, gap: r.y - table[n].end, on: r.cells[0].c === 0 })), usual = mid(gaps.filter((g) => g.on).map((g) => g.gap).concat(gaps.length ? [] : [0])) || 0;
  const whole = [];
  table.forEach((r, n) => {
    const p = whole[whole.length - 1];
    const on = (x) => { const y = p.cells.find((z) => z.c === x.c); return y && goesOn(y.t, x.t); };
    if (n && p && r.cells[0].c > 0 && r.cells.every((x) => p.cells.some((y) => y.c === x.c)) && (gaps[n - 1].gap < usual - 0.2 * r.h || r.cells.some(on))) { for (const x of r.cells) { const y = p.cells.find((z) => z.c === x.c); y.t = /\p{L}-$/u.test(y.t) && /^\p{Ll}/u.test(x.t) ? y.t.slice(0, -1) + x.t : y.t + ' ' + x.t; } p.end = r.end; p.x = p.x.concat(r.x); }
    else whole.push(r);
  });
  table = whole;
  const all = rows.flatMap((r) => r.x);
  if (sheet) {                                               // and the numbers beside its rows: neither is part of the table
    const num = table.filter((r) => r.cells[0].c === 0 && /^\d+$/.test(r.cells[0].t));
    if (num.length > table.length * 0.6 && num.every((r, i) => !i || +r.cells[0].t > +num[i - 1].cells[0].t)) table = table.map((r) => ({ ...r, cells: r.cells.filter((x) => !(x.c === 0 && /^\d+$/.test(x.t))) })).filter((r) => r.cells.length);
  }
  // every line cut a sentence in two: one row with much writing in it. Read down each column, never across
  let cut = 0, below = 0;
  table.forEach((r, n) => { if (n) for (const x of r.cells) { const y = table[n - 1].cells.find((z) => z.c === x.c); if (y) { below++; if (goesOn(y.t, x.t)) cut++; } } });
  const box = { x: Math.min(...all.map((x) => x.x)), r: Math.max(...all.map((x) => x.x + x.w)), y: Math.min(...all.map((x) => x.y)), b: Math.max(...all.map((x) => x.y + x.h)) };
  if (others.some((o) => o.y < box.b && o.y + o.h > box.y && o.x < box.r && o.x + o.w > box.x)) return null;
  if (below > 3 && cut > below * 0.3) {
    if (cols.length < 3) return null;                        // two columns of a page: file.js and picture.js know those
    return { down: cols.map((_c, c) => table.map((r) => (r.cells.find((x) => x.c === c) || { t: '' }).t).filter(Boolean).reduce((t, n) => (/\p{L}-$/u.test(t) && /^\p{Ll}/u.test(n) ? t.slice(0, -1) + n : t ? t + ' ' + n : n), '')).filter(Boolean), items: all, top: box.y, bottom: box.b };
  }
  const filled = table.filter((r) => r.cells.length > 1), cells = table.flatMap((r) => r.cells), n = new Set(cells.map((x) => x.c)).size;
  if (n < 2 || filled.length < 3 && !(n > 2 && filled.length === 2 && cells.some((x) => numeric(x.t))) || filled.length < table.length * 0.7) return null;
  if (filled.filter((r) => r.cells.some((x) => x.c > 0 && /^(?:[:=]{1,3}\s|[:=]{1,3}$)/.test(x.t))).length > filled.length * 0.3) return null;       // code and formulas
  if (filled.reduce((s, r) => s + r.cells.reduce((k, x) => k + x.s, 0), 0) < filled.length * n * 0.5) return null;
  if (cells.filter((x) => x.t.split(/\s+/).length > 9).length > cells.length * 0.25) return null;              // two columns of writing side by side
  if (cells.filter((x) => /^[,.;:)\]”]|^[(\[“"]$|[(\[,]$/.test(x.t)).length > cells.length * 0.12) return null;       // a sentence with gaps in it
  if (n === 2 && cells.filter((x) => x.c === cells[0].c).every((x) => /^(?:[•·▪◦‣o–-]|\(?(?:\d{1,2}|[a-z])[.)])$/.test(x.t))) return null;       // a list with bullets
  if (n === 2 && !(filled.length > 2 && filled.filter((r) => { const v = r.cells[r.cells.length - 1].t; return numeric(v) || YES.test(v) || NO.test(v); }).length >= filled.length * 0.5) && !(filled.length > 3 && filled.every((r) => letters(r.cells[0].t).length < 30))) return null;
  return { rows: table.map((r) => r.cells), ys: table.map((r) => r.y), items: all, top: box.y, bottom: box.b };
}

module.exports = { value, tell, prepare, expand, blocksOf, grids };

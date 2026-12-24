// Turns a sentence into the exact sounds her Kokoro voice should make. Kokoro skips every word it has no sounds for,
// so nothing may be left out here: dictionary first, then word endings, joined words, spelled-out letters, and
// last a sounded-out guess. Your own words (my-words.txt in her voice folder) always win.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { soundOut } = require('./sound-out');
const { number } = require('./speakable');

// words people say differently from how they look, and that the dictionary lacks
const FIXED = {
  microsoft: 'mˈIkɹəsˌɔft', kubernetes: 'kˌubəɹnˈɛtiz', kuala: 'kwˈɑlə', lumpur: 'lʊmpˈʊɹ', nguyen: 'wˈɪn', ghidra: 'ɡˈidɹə', oauth: 'ˈO ˌɔθ',
  linux: 'lˈɪnəks', sudo: 'sˈudu', nginx: 'ˈɛnʤən ˈɛks', github: 'ɡˈɪthˌʌb', youtube: 'jˈutˌub', openai: 'ˈOpən ˌAˈI', wifi: 'wˈIfˌI', iphone: 'ˈIfˌOn', ios: 'ˌIˌOˈɛs', macos: 'mˈæk ˌOˈɛs',
  ransomware: 'ɹˈænsəmwˌɛɹ', malware: 'mˈælwˌɛɹ', exfiltrate: 'ˈɛksfɪltɹˌAt', siem: 'sˈɪm', mitre: 'mˈITəɹ', sql: 'sˈikwəl', json: 'ʤˈAsən', gui: 'ɡˈui', hermes: 'hˈɜɹmiz', deepseek: 'dˈipsˌik'
};
for (const k of Object.keys(FIXED)) FIXED[k] = FIXED[k].replace(/T/g, 't');
// small words are said lightly inside a sentence
const LIGHT = { a: 'ɐ', an: 'ən', to: 'tə', and: 'ænd', of: 'ʌv', your: 'jʊɹ', "i'm": 'Im' };
const PAST = /^(?:have|has|had|having|'ve|was|were|is|are|be|been|being|i've|you've|we've|they've|never|already|widely|well|get|got)$/;
const SHORT = [[/\bMr\./g, 'Mister'], [/\bMrs\./g, 'Missus'], [/\bMs\./g, 'Miz'], [/\bDr\./g, 'Doctor'], [/\bProf\./g, 'Professor'], [/\bSt\.(?= [A-Z])/g, 'Saint'],
  [/\be\.g\.,?/gi, 'for example,'], [/\bi\.e\.,?/gi, 'that is,'], [/\betc\./gi, 'et cetera.'], [/\bvs\.?(?=\s)/gi, 'versus'], [/\bapprox\./gi, 'approximately'],
  [/\bNo\. (?=\d)/g, 'number '], [/\bFig\. ?(?=\d)/gi, 'figure '], [/\bet al\./gi, 'and others'], [/\bU\.S\.A?\.?/g, 'US'], [/\bU\.K\.?/g, 'UK'], [/\ba\.m\./gi, 'AM'], [/\bp\.m\./gi, 'PM']];
const UNIT = { km: 'kilometres', kg: 'kilograms', cm: 'centimetres', mm: 'millimetres', mb: 'megabytes', gb: 'gigabytes', tb: 'terabytes', kb: 'kilobytes', ghz: 'gigahertz', mhz: 'megahertz', ms: 'milliseconds', mph: 'miles per hour' };
const MONEY = { $: 'dollars', '£': 'pounds', '€': 'euros', '¥': 'yen', RM: 'ringgit', US$: 'US dollars' };
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

function whole(s) {                                          // any size of whole number
  const n = Number(s);
  if (s.length > 15) return s.split('').map((d) => number(+d)).join(' ');
  for (const [size, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) {
    if (n >= size) return whole(String(Math.floor(n / size))) + ' ' + name + (n % size ? ' ' + whole(String(n % size)) : '');
  }
  return number(n);
}
function year(s) {
  const a = +s.slice(0, 2), b = +s.slice(2);
  if (a === 20 && b < 10) return 'two thousand' + (b ? ' ' + number(b) : '');
  return number(a) + ' ' + (b === 0 ? 'hundred' : b < 10 ? 'oh ' + number(b) : number(b));
}
function ordinal(s) {
  const w = whole(s).split(' ');
  const last = w.pop();
  w.push(ORD[last] || (last.endsWith('y') ? last.slice(0, -1) + 'ieth' : last + 'th'));
  return w.join(' ');
}
const plural = (w) => (w.endsWith('y') ? w.slice(0, -1) + 'ies' : w.endsWith('x') ? w + 'es' : w + 's');

// numbers, signs and short forms written out as words
function spellOut(text) {
  let t = String(text).normalize('NFKC')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\uFE0F\u200B-\u200D]/gu, ' ')
    .replace(/[’‘ʼ]/g, "'").replace(/[“”]/g, '"')
    .replace(/\[(?:\d+|[a-z]|note \d+|citation needed|edit)\]/gi, '')                         // [1], [citation needed]
    .replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/gi, (_m, h) => ' ' + h.replace(/[.]/g, ' dot ') + ' ')
    .replace(/\b([a-z0-9-]{2,})\.(com|org|net|io|ai|dev|gov|edu|my|co)\b/gi, '$1 dot $2');
  for (const [re, w] of SHORT) t = t.replace(re, w);
  return t
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(US\$|\bRM|[$£€¥]) ?(\d+(?:\.\d+)?)(?: ?(million|billion|trillion|thousand|[kmb])\b)?/gi, (_m, c, n, big) => {
      const size = { k: 'thousand', m: 'million', b: 'billion' }[(big || '').toLowerCase()] || big || '';
      const cents = !size && /^(\d+)\.(\d\d)$/.exec(n);
      const name = MONEY[c.toUpperCase()] || MONEY[c];
      if (cents) return `${cents[1]} ${name}${+cents[2] ? ' ' + cents[2].replace(/^0/, '') : ''}`;
      return `${n} ${size} ${n === '1' && !size ? name.replace(/s$/, '') : name}`;
    })
    .replace(/\b(\d{1,2}):(\d\d)\b/g, (_m, h, m) => number(+h) + (m === '00' ? " o'clock" : m[0] === '0' ? ' oh ' + number(+m) : ' ' + number(+m)))
    .replace(/\b(\d+)\s?-\s?(?=\d)/g, '$1 to ').replace(/\b(\d+)\s?[–—]\s?(?=\d)/g, '$1 to ')
    .replace(/(\d)\s?%/g, '$1 percent').replace(/(\d)\s?°\s?([CF])\b/g, (_m, d, u) => `${d} degrees ${u === 'C' ? 'Celsius' : 'Fahrenheit'}`)
    .replace(/(\d)\s?(km|kg|cm|mm|mb|gb|tb|kb|ghz|mhz|ms|mph)\b/gi, (_m, d, u) => `${d} ${UNIT[u.toLowerCase()]}`)
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_m, d) => ordinal(d))
    .replace(/\b(1[1-9]|20)(\d)0s\b/g, (_m, a, b) => `${number(+a)} ${b === '0' ? 'hundreds' : plural(number(+b * 10))}`)
    .replace(/\b(\d+(?:\.\d+)+)\b/g, (m) => m.split('.').map((p, i) => (i ? p.split('').map((d) => number(+d)).join(' ') : whole(p))).join(' point '))
    .replace(/\b(1[1-9]\d\d|20\d\d)\b/g, (m) => year(m))
    .replace(/\d+/g, (d) => ` ${d.length > 1 && d[0] === '0' ? d.split('').map((x) => number(+x)).join(' ') : whole(d)} `)
    .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/@/g, ' at ').replace(/#(?=\w)/g, ' hash ')
    .replace(/\s[-–—]+\s|[–—]+/g, ' — ').replace(/([A-Za-z])[-/_]+(?=[A-Za-z])/g, '$1 ')
    .replace(/[*_~^|<>\\{}[\]/]/g, ' ');
}

class Pronouncer {
  constructor(lexiconFile, myWordsFile, log = () => {}) {
    this.dict = new Map();
    for (const l of fs.readFileSync(lexiconFile, 'utf8').split('\n')) {
      const at = l.indexOf(' ');
      if (at > 0) this.dict.set(l.slice(0, at), l.slice(at + 1).replace(/ /g, '').trim());
    }
    this.rules = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', 'voice', 'sounds-us-en.json.gz'))));
    this.mineFile = myWordsFile; this.mine = new Map(); this.mineStamp = 0; this.log = log;
    this.guessed = new Map();
  }

  // your own list: one "word = how it sounds" per line, the right side in plain words ("Reichelmei = rye shell may")
  loadMine() {
    let at = 0;
    try { at = fs.statSync(this.mineFile).mtimeMs; } catch (_) { /* none yet */ }
    if (at === this.mineStamp) return;
    this.mineStamp = at; this.mine = new Map();
    if (!at) return;
    for (const l of fs.readFileSync(this.mineFile, 'utf8').split('\n')) {
      const m = /^\s*([^#=]+?)\s*=\s*(.+?)\s*$/.exec(l);
      if (m) this.mine.set(m[1].toLowerCase(), m[2].split(/[\s-]+/).map((w) => this.word(w.toLowerCase())).join(''));
    }
  }

  // add the sound of an ending to a known word: target -> targets, fix -> fixes, start -> started
  ending(w) {
    const base = (...c) => { for (const b of c) if (b.length > 1 && (FIXED[b] || this.dict.has(b))) return FIXED[b] || this.dict.get(b); return null; };
    const say = (b) => { const z = b.replace(/[ˈˌː]/g, ''); return z[z.length - 1]; };
    const s = (b) => (/[szʃʒʧʤ]/.test(say(b)) ? b + 'ᵻz' : /[ptkfθ]/.test(say(b)) ? b + 's' : b + 'z');
    let b;
    if (/'s$/.test(w) && (b = base(w.slice(0, -2)))) return s(b);
    if (/s'$/.test(w) && (b = base(w.slice(0, -1)) || this.ending(w.slice(0, -1)))) return b;
    if (/ies$/.test(w) && (b = base(w.slice(0, -3) + 'y'))) return b + 'z';
    if (/s$/.test(w) && !/ss$/.test(w) && (b = base(w.slice(0, -1), w.endsWith('es') ? w.slice(0, -2) : ''))) return s(b);
    const twice = /([bdfgklmnprtvz])\1(?:ed|ing|er)$/.test(w);
    if (/ied$/.test(w) && (b = base(w.slice(0, -3) + 'y'))) return b + 'd';
    if (/ed$/.test(w) && (b = base(w.slice(0, -2), w.slice(0, -1), twice ? w.slice(0, -3) : ''))) return /[td]/.test(say(b)) ? b + 'ᵻd' : /[pkfθsʃʧ]/.test(say(b)) ? b + 't' : b + 'd';
    if (/ing$/.test(w) && (b = base(w.slice(0, -3), w.slice(0, -3) + 'e', twice ? w.slice(0, -4) : ''))) return b + 'ɪŋ';
    if (/er$/.test(w) && (b = base(w.slice(0, -2), w.slice(0, -1), twice ? w.slice(0, -3) : ''))) return b + 'əɹ';
    if (/ers$/.test(w) && (b = this.ending(w.slice(0, -1)))) return b + 'z';
    if (/ly$/.test(w) && (b = base(w.slice(0, -2)))) return b + 'li';
    if (/^(?:un|re|non|pre|anti|multi|micro|cyber|hyper|super|over|under|auto|inter)/.test(w)) {
      const p = /^(?:un|re|non|pre|anti|multi|micro|cyber|hyper|super|over|under|auto|inter)/.exec(w)[0];
      const r = w.slice(p.length);
      if (r.length > 2 && (b = base(r) || this.ending(r))) return (this.dict.get(p) || soundOut(p, this.rules)).replace(/ˈ/g, 'ˌ') + b;
    }
    return null;
  }

  letters(w) {
    const l = [...w].map((c) => (c === 'a' ? 'ˈA' : this.dict.get(c) || ''));
    return l.map((p, i) => (i < l.length - 1 ? p.replace(/ˈ/g, 'ˌ') : p)).join('');        // the last letter is stressed: A-P-I
  }

  word(w) {
    const known = this.mine.get(w) || FIXED[w] || this.dict.get(w);
    if (known) return known;
    if (this.guessed.has(w)) return this.guessed.get(w);
    let p = this.ending(w);
    if (!p) {                                                // two known words joined: info + stealer
      let best = 0;
      for (let i = 3; i <= w.length - 3; i++) {
        const a = w.slice(0, i), b = w.slice(i);
        if ((this.dict.has(a) || FIXED[a]) && (this.dict.has(b) || FIXED[b] || this.ending(b)) && Math.min(i, w.length - i) > best) {
          best = Math.min(i, w.length - i);
          p = this.word(a) + this.word(b).replace(/ˈ/g, 'ˌ');
        }
      }
    }
    if (!p) {
      const bare = w.replace(/[^a-z]/g, '');
      p = !bare ? '' : bare.length < 2 || !/[aeiouy]/.test(bare) ? this.letters(bare) : soundOut(bare, this.rules);
    }
    if (this.guessed.size > 5000) this.guessed.clear();
    this.guessed.set(w, p);
    return p;
  }

  // the sounds of one sentence, as Kokoro writes them
  say(text) {
    this.loadMine();
    const shouting = !/[a-z]/.test(text) && text.length > 12;                  // a heading all in capitals is not an acronym
    const clean = spellOut(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '');          // é is said like e
    const bits = clean.match(/[A-Za-z]+(?:'[A-Za-z]+)*'?|[.,!?;:()"—…]/g) || [];
    const words = [];
    for (const raw of bits) {
      if (!/[A-Za-z]/.test(raw)) { words.push({ mark: raw }); continue; }
      const b = raw.replace(/'$/, (m) => (/s'$/i.test(raw) ? m : ''));
      const low = b.toLowerCase();
      if (this.mine.has(low) || FIXED[low]) { words.push({ low, p: this.word(low) }); continue; }
      const caps = /^([A-Z]{2,6})(?:'?(s))?$/.exec(b);
      if (caps && !shouting) {
        const c = caps[1].toLowerCase();
        const spell = c.length === 2 || (c.length < 6 && !this.dict.has(c)) || /^(?:aws|usa|fbi|cia|eu|api|cpu|gpu|ceo|cto|iot|ssh|url|vpn|mfa|faq|diy|who|apt|soar|edr|xdr)$/.test(c) && !/^(?:soar)$/.test(c);
        if (spell && !FIXED[c]) { words.push({ low, p: this.letters(c) + (caps[2] ? 'z' : '') }); continue; }
      }
      if (!this.dict.has(low) && /[a-z][A-Z]|^[A-Z][A-Z][a-z]{2}/.test(b)) {                 // PowerShell, OAuth
        const parts = b.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z]{2})/g, '$1 $2').split(' ');
        for (const q of parts) words.push({ low: q.toLowerCase(), p: /^[A-Z]{1,5}$/.test(q) ? this.letters(q.toLowerCase()) : this.word(q.toLowerCase()) });
        continue;
      }
      words.push({ low, p: this.word(low) });
    }
    let out = '';
    words.forEach((w, i) => {
      if (w.mark) { out = out.trimEnd() + (w.mark === '—' ? ' — ' : w.mark === '(' || (w.mark === '"' && !/[\w"]$/.test(out)) ? ' ' + w.mark : w.mark + ' '); return; }
      const next = words[i + 1], prev = words[i - 1];
      const ends = !next || next.mark;
      let p = w.p;
      if (!this.mine.has(w.low)) {
        if (w.low === 'the') p = !ends && /^[ˈˌ]?[AIOWYaiuæɑɔəɛɜɪʊʌ]/.test(next.p) ? 'ði' : 'ðə';
        else if (!ends && LIGHT[w.low]) p = LIGHT[w.low];
        else if (w.low === 'read' && [1, 2, 3].some((k) => words[i - k] && PAST.test(words[i - k].low || ''))) p = 'ɹˈɛd';
        else if (w.low === 'live' && prev && /^(?:to|who|that|people|i|you|we|they|can|could|would|will|and|not|don't)$/.test(prev.low || '')) p = 'lˈɪv';
        else if (w.low === 'lives' && prev && /^(?:he|she|it|who|that|which)$/.test(prev.low || '')) p = 'lˈɪvz';
        else if (/^(?:record|content)$/.test(w.low) && w.low === 'content' && !(prev && /^(?:is|was|be|am|are|were|feel|very)$/.test(prev.low || ''))) p = 'kˈɑntɛnt';
        else if (w.low === 'record' && prev && /^(?:to|will|can|could|would|should|must|i|you|we|they)$/.test(prev.low || '')) p = 'ɹəkˈɔɹd';
        else if (w.low === 'use' && prev && /^(?:the|of|in|for|its|their|his|her|my|your|no|any|personal|widespread)$/.test(prev.low || '')) p = 'jˈus';
        else if (w.low === 'close' && prev && /^(?:to|will|can|please|must|should)$/.test(prev.low || '')) p = 'klˈOz';
      }
      if (p) out += (out && !/[\s("]$/.test(out) ? ' ' : '') + p;
    });
    return out.replace(/\s+/g, ' ').trim();
  }
}

module.exports = { Pronouncer, spellOut };

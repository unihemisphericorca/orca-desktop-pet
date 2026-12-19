// Her speaking voice silently skips any word it does not have, so what you hear would not match what you read.
// This rewrites a sentence into words it does know. Only the sound changes; the words shown stay as she wrote them.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SAY = { spotify: 'spotty fie', heya: 'hey ya' };

function number(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + number(n % 100) : '');
  if (n < 1000000) return number(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + number(n % 1000) : '');
  return String(n).split('').map((d) => ONES[+d]).join(' ');
}

// known(word) says whether the voice has this word
function speakable(text, known) {
  const t = String(text)
    .replace(/[’‘]/g, "'")
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(\d+)\.(\d+)/g, (_m, a, b) => `${a} point ${b.split('').join(' ')} `)
    .replace(/%/g, ' percent ').replace(/&/g, ' and ')
    .replace(/\d+/g, (d) => ` ${number(+d)} `)
    .replace(/[-–—/]/g, ' ');
  return t.replace(/[A-Za-z']+/g, (w) => {
    const l = w.toLowerCase().replace(/^'+|'+$/g, '');
    if (!l || known(l)) return w;
    if (SAY[l]) return SAY[l];
    const s = /^(.+)'s$/.exec(l);
    if (s && known(s[1])) return /^(that|what|here|there|where|how|when|why|who|he|she|it)$/.test(s[1]) ? s[1] + ' is' : s[1];
    for (let i = l.length - 3; i >= 3; i--) if (known(l.slice(0, i)) && known(l.slice(i))) return l.slice(0, i) + ' ' + l.slice(i);   // joined words
    return w;
  }).replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
}

module.exports = { speakable, number };

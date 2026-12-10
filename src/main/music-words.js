// Plain music requests ("skip this song", "pause the music") are handled by the app itself, so they are quick
// and never reach her brain. Only whole short requests count: "skip lunch today" is ordinary talk.
const START = String.raw`^\W*(?:(?:hey\s+)?orca\W+)?(?:(?:please|can you|could you|will you)\W+)*`;
const END = String.raw`(?:\W+(?:please|for me|orca))*\W*$`;
const THING = String.raw`(?:\W+it|(?:\W+(?:this|the|that|a))?(?:\W+(?:song|track|music|one))?)`;
const rule = (body) => new RegExp(START + body + END, 'i');

const RULES = [
  ['next', rule(String.raw`(?:skip${THING}|next(?:\W+(?:song|track|one))?|(?:play\W+)?(?:the\W+)?next\W+(?:song|track|one))`)],
  ['prev', rule(String.raw`(?:(?:play\W+)?(?:the\W+)?(?:previous|last)\W+(?:song|track|one)|previous|go\W+back(?:\W+a)?\W+(?:song|track))`)],
  ['pause', rule(String.raw`(?:(?:pause|stop)\W+(?:the\W+|this\W+)?(?:song|track|music|spotify)|pause)`)],
  ['play', rule(String.raw`(?:(?:play|resume|continue)\W+(?:the\W+|some\W+|my\W+)?(?:song|track|music|spotify)|resume)`)]
];

function musicCommand(text) {
  const hit = RULES.find(([, re]) => re.test(String(text).trim()));
  return hit ? hit[0] : null;
}

module.exports = { musicCommand };

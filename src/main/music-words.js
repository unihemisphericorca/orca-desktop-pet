// Plain music requests ("can you skip this song for me", "turn it down a bit") are handled by the app itself,
// so they are quick and never reach her brain. Politeness and filler words are removed first, and what is
// left must be a whole request: "skip lunch today" is ordinary talk.
const FILLER = /\b(?:hey|hi|ok|okay|um+|uh+|so|orca|please|pls|kindly|can you|could you|would you|will you|can we|help me|i want you to|i need you to|i want to|i wanna|let's|lets|for me|right now|now|just|again|a bit|a little|a tiny bit|some more|go ahead and|thank you|thanks)\b/g;
const SMALL = /\b(?:the|this|that|a|an|my|me|some|to|on)\b/g;

const THING = '(?:song|track|music|one|spotify|playlist|tune)s?';
const SOUND = '(?:volume|sound|music|song|spotify|it)';
const RULES = [
  ['playlist', `(?:(?:change|switch|next|(?:play |put on )?(?:different|another))(?: to)?(?: different| another)? playlists?)`],
  ['next', `(?:skip(?: ${THING}| it)?|next(?: ${THING})?|(?:play|go|switch) next(?: ${THING})?|(?:change|switch)(?: ${THING}))`],
  ['prev', `(?:(?:play |go )?(?:previous|last)(?: ${THING})?|(?:go )?back(?: ${THING})?|go back(?: one)?(?: ${THING})?|rewind(?: ${THING})?)`],
  ['volup', `(?:switch (?:${SOUND} )+up|(?:turn|tune|pump|crank) (?:up(?: ${SOUND})?|(?:${SOUND} )+up)|(?:volume|sound|music) up|(?:increase|raise) (?:${SOUND} ?)+|(?:make (?:it |${SOUND} )?)?louder)`],
  ['voldown', `(?:switch (?:${SOUND} )+down|(?:turn|tune) (?:down(?: ${SOUND})?|(?:${SOUND} )+down)|(?:volume|sound|music) down|(?:decrease|lower|reduce) (?:${SOUND} ?)+|(?:make (?:it |${SOUND} )?)?(?:quieter|softer))`],
  ['pause', `(?:pause(?: ${THING}| it)?|stop(?: playing)? ${THING})`],
  ['play', `(?:(?:play|resume|continue|start|open)(?: ${THING})+|(?:play|resume|continue) spotify|resume|play music)`]
].map(([name, body]) => [name, new RegExp(`^${body}$`)]);

function musicCommand(text) {
  const t = String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ')
    .replace(FILLER, ' ').replace(SMALL, ' ').replace(/\s+/g, ' ').trim();
  const hit = t && RULES.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}

// "swim to the middle of my laptop", "go to the top right corner": handled by the app too, so she
// really goes, instead of only saying that she will
const GO = /^(?:swim|go|move|come)(?: over| back)? (middle|centre|center|left|right|top|bottom|top left|top right|bottom left|bottom right)(?: side| corner| part)?(?: of)?(?: laptop| screen| laptop screen)?$/;
function swimCommand(text) {
  const t = String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ')
    .replace(FILLER, ' ').replace(SMALL, ' ').replace(/\s+/g, ' ').trim();
  const m = GO.exec(t);
  return m ? { act: 'body', name: 'goto:' + m[1].replace(/centre|center/, 'middle'), laptop: /\blaptop\b/.test(t) } : null;
}

module.exports = { musicCommand, swimCommand };

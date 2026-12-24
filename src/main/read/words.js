// Understands any way of asking her to read, and what you may say while she reads. Loose on purpose: speech is heard imperfectly.
// Saying what to read is never needed: without it she reads what is on the screen in front of you.
const { wanted } = require('./where');
const { placeOf, songsCommand } = require('./screen');
const clean = (t) => String(t).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\b(?:hey|okay|ok|please|orca|orka|hawker|hawka|oh|ah|hi|um+|uh+|so|now|just|can you|could you|will you|would you|for me|thanks|thank you)\b/g, ' ').replace(/\s+/g, ' ').trim();

const THING = '(?:articles?|page|pages|story|post|blog|news|paper|screen|document|chapter|book|website|text|paragraph|this|that|it|tables?|selection|tab|notes?|obsidian)';
// where the words are, when you say so. must: if it is not open, say that instead of reading something else
function sourceOf(text) {
  const t = String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const called = /\b(?:pdf|file|document|doc|paper|book)(?: file)? (?:called|named|titled|about) (.{3,})$/.exec(t);
  if (called && !/\babout\b/.test(called[0].slice(0, 20))) return { file: called[1] };
  if (/\b(?:claude|clod|claud)(?:'s)?\b|\bcloud(?:'s)? (?:said|says|wrote|just|app|answer|reply|message|window|code)|\bwhat cloud\b/.test(t)) return { app: /^Claude$/i, must: true };
  if (/\b(?:chat ?gpt)\b/.test(t)) return { app: /^ChatGPT$/i, title: /chatgpt/i, must: true };
  if (/\b(?:obsidian|my notes?|the notes?)\b/.test(t)) return { app: /^Obsidian$/i, must: true };
  if (/\b(?:pdfs?|p d f|preview)\b/.test(t)) return { app: /^(?:Preview|Skim|Adobe Acrobat.*|Acrobat.*|PDF Expert)$/i, title: /\.pdf\b/i };
  if (/\bword (?:document|doc|file)\b|\bmicrosoft word\b/.test(t)) return { app: /^Microsoft Word$/i, must: true };
  const place = placeOf(text);                               // songs, calendar, emails...: the window that shows those
  if (place) return place;
  if (/\b(?:brave|browser|safari|chrome|website|web ?page|web ?site)\b/.test(t)) return { app: /^(?:Brave|Google Chrome|Safari|Firefox|Arc|DuckDuckGo)/i };
  return null;
}
const START = new RegExp(`^(?:i want you to |i'd like you to |i need you to |let's |help me |start |begin |go |to )*(?:read|reed|red|reads|reading)(?: (?:to )?me)?(?: (?:out|aloud|loud|me|the|this|that|my|whole|entire|rest|of|current|whats|what's|on|from|in))* ?(?:${THING}\\b.*|aloud|out loud|to me|here|me)?$`);
// any other request with reading in it: "could you maybe read what is on my screen", "I want to hear this article"
const ASK = new RegExp(`^(?!(?:what|who|why|when|where|how|is|are|was|were|does|do you|i (?:was|am|have|read|like|love|just|already)|i've|i'm)\\b).{0,45}\\b(?:read|reed|red|reading|hear|listen to)\\b.{0,40}\\b(?:${THING}|notes?|obsidian|brave|browser|aloud|out loud|to me|pdf)\\b.{0,30}$`);
const NOT = /\b(?:mind|memor\w+|palm|message|messages|email|emails|did|have you|ever|book called|playlist)\b/;

// any sentence that asks for reading, with no thing named: "can you read this", "read something in front of my screen for me",
// "what does it say", "say it out loud". Also the ways "read" is misheard, when the rest is clearly about the screen.
const ABOUT_READING = /^(?:(?:what|who|why|when|where|how|is|are|was|were|does|did|have|has) (?!does (?:it|this|that)\b)|do (?:you|i|we|people)\b|you (?:read|are|can|were)|i(?:'m| am| was| have|'ve| already| just| usually| often)? (?:read|reading|like|love|hate|enjoy|don't|didn't)\b)/;
const MADE_UP = /\b(?:poem|poetry|joke|bedtime|fairy ?tale|horoscope|fortune|lips|minds?|palm|room|playlist|song|books? (?:called|about|to)|between the lines)\b/;
const SCREEN = /\b(?:in front of|my screen|the screen|on (?:the |my )?screen|out loud|aloud)\b/;
function anyAsk(text) {
  const t = String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\b(?:hey|hello|okay|ok|please|orca|orka|oh|ah|hi|um+|uh+|so|well|like|just|wait|yeah|yes|no|maybe|actually|basically|kind of|thanks|thank you)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const asks = /^(?:can|could|will|would|would you mind|do you think you can) (?:you|u|we|i)\b/.test(t) || /^(?:do you mind|would you mind)\b/.test(t);
  const s = t.replace(/^(?:do you think )?(?:can|could|will|would) (?:you|u|i|we)\b(?: (?:help me|be able to|get you to|have you|ask you to))*/, '').replace(/^(?:do|would) you mind\b/, '').trim();
  if (MADE_UP.test(s) || /\b(?:messages?|emails?) *$/.test(s) || /\bread(?:ing)? (?:about|up on)\b/.test(s)) return false;
  if (/^what(?:'s| does| is) (?:it|this|that|(?:this|the) (?:page|article|note|screen)|my screen|(?:on |in front of )?(?:my |the )?screen) (?:say|saying)s?\b/.test(s)) return true;
  if (/^(?:say|speak|narrate) (?:it|this|that|these|those|the (?:words|text|page))\b.*\b(?:out|aloud|loud|me|screen)\b|^narrate\b/.test(s)) return true;
  if (/^(?:write|right|lead|weed|road|rate)\b/.test(s) && SCREEN.test(s)) return true;
  if (/^(?:reed|red|reid|rid|breed|reads?|reet) (?:it|this|that|these|those|here|for me|to me|me|out|aloud|something|everything|anything|what|whatever)\b/.test(s)) return true;
  if (!asks && ABOUT_READING.test(s)) return false;
  if (/\b(?:don't|do not|not|never|stop) (?:\w+ )?read/.test(s)) return false;
  return /\b(?:read|reading)\b/.test(s);
}

// active: she is reading, or has paused. Returns { act, ... } or null.
function readCommand(text, active) {
  const t = clean(text);
  if (!t) return null;
  const songs = songsCommand(text);
  if (songs) return songs;
  const src = sourceOf(text);
  let want = wanted(text);
  if (want && want.without !== undefined && /^(?:this|that|it|me|anything|now|yet)?$/.test(want.without)) return null;       // "don't read this"
  if (/\b(?:previous|earlier|one before)\b.*\b(?:answer|reply|message|response)\b|\b(?:answer|reply|message|response) before\b/.test(t)) want = { back: 1 };
  else if (src && src.file) want = null;                     // the name of a file is not a part of it
  const verb = /^(?:i want you to |i'd like you to |let's |help me |start |go |only |begin )*(?:read|reed|reading|hear|listen to)\b/;
  if (verb.test(t) && (src || /\b(?:your|the|that|last|latest|newest|previous)(?: \w+)? (?:answer|reply|response)\b/.test(t) || (want && want.back))) return { act: 'read', want: want || {}, src };
  if (active) {
    // "skip to the conclusion", "read the part about pricing instead"; plain "next section" and "skip this part" are handled below
    if (want && !want.here && (want.list || !/^(?:what|which|who|why|how)\b/.test(t)) && !/\b(?:next|previous|again|back)\b/.test(t) && /\b(?:read|start|begin|go|jump|move|skip|what|which|list|just|only)\b/.test(String(text).toLowerCase()) && !(/\bskip\b/.test(t) && !/\bskip (?:\w+ )?to\b/.test(t))) return { act: 'goto', want };
    if (/^(?:stop|quit|end|cancel|finish)(?: the)? (?:reading|it|this|article)\b|^(?:that's |that is )?enough\b|^(?:quit|cancel|close it|never mind|nevermind)$|^stop$/.test(t)) return { act: 'stop' };
    if (/^(?:pause|paws|pose|cause|coals|wait|hold on|hold|hang on|one (?:second|sec|moment)|shush|quiet)(?: (?:reading|reding|it|there|a (?:second|sec|moment|minute)))*$/.test(t)) return { act: 'pause' };
    if (/^(?:continue|resume|carry on|go on|go ahead|keep (?:going|reading)|unpause|play|start again|where were we)(?: (?:reading|it|from there|the article|with it))*$/.test(t)) return { act: 'resume' };
    if (/\b(?:skip|next)\b/.test(t)) return { act: 'skip', by: /\btable\b/.test(t) ? 'table' : /\b(?:section|chapter|heading|part)\b/.test(t) ? 'section' : 'paragraph' };
    if (/^(?:go )?back\b|\b(?:previous|repeat|rewind|say (?:that|it) again|read (?:that|it) again|again)\b/.test(t)) return { act: 'back' };
    if (/\b(?:slower|slow down|too fast)\b/.test(t)) return { act: 'speed', by: -1 };
    if (/\b(?:faster|speed up|quicker|too slow)\b/.test(t)) return { act: 'speed', by: 1 };
    if (/\b(?:follow\w*|scroll\w*)\b/.test(t)) return { act: /\b(?:stop|don't|no|without)\b/.test(t) ? 'stay' : 'follow' };
  }
  // one part of it: "only read the introduction", "start reading at the part about safety"
  if (want && !want.list && /^(?:only |just |start |begin |go |let's |i want you to |i want to )*(?:read|reed|reading|hear|skim|leave out|don't read)\b/.test(t) && !/\b(?:messages?|emails?|palm|mind) *$/.test(t)) return { act: 'read', want };
  if (want && (want.list || want.gist) && /\b(?:article|page|note|story|document|this|it|here)\b/.test(t)) return { act: 'read', want };
  if (NOT.test(t.replace(/^mind (?=reading)/, '')) && !SCREEN.test(String(text).toLowerCase())) return null;
  if ((START.test(t) || ASK.test(t)) && t.split(' ').length > 1) return { act: 'read', want: want || (/\b(?:this|current) page\b/.test(t) ? { thisPage: true } : {}), src };
  // loose: your sentence may not be finished yet, so the microphone does not close on it
  if (anyAsk(text)) return { act: 'read', want: want && !want.about ? want : {}, src, loose: true };
  return null;
}

// "can you read this picture", "what does the sign say", "what's in this photo", "can you see this picture?"
const PIC = '(?:pictures?|photos?|images?|pics?|diagrams?|charts?|graphs?|infographics?|posters?|memes?|drawings?|illustrations?|screenshots?|comics?|cartoons?|photographs?)';
function pictureCommand(text) {
  const t = String(text).toLowerCase().replace(/[\u2019]/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\b(?:hey|hello|okay|ok|please|orca|oh|um+|uh+|so|well|like|just|and|also|now|thanks|thank you)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(?:take|draw|make|create|send|change|post|delete|save|don't|do not|yesterday|of you|your (?:picture|photo)|profile)\b|^(?:i|you|we|they|he|she) (?!want|need)/.test(t)) return null;
  const pic = new RegExp(`\\b${PIC}\\b`).test(t);
  const seen = /^(?:can|could|do) you see (?:this|that|it|what(?:'s| is) (?:this|that|on (?:my|the) screen))$|^what do you see\b|^what(?:'s| is| am i looking at)? ?(?:this|that|in this|in that)?$|^describe (?:this|that|it)\b/.test(t) && /see|looking|describe/.test(t);
  if (!pic && !seen) return null;
  if (!seen && !/\b(?:read|reed|red|see|look|what|what's|describe|explain|words|text|say|says|tell)\b/.test(t)) return null;
  return /\b(?:see|what's in|what is in|what is (?:this|that|the)|what's (?:this|that|the)|describe|look|explain|tell me about)\b/.test(t) && !/\b(?:read|says?|words?|text)\b/.test(t) ? { what: true } : {};
}

module.exports = { readCommand, sourceOf, pictureCommand };

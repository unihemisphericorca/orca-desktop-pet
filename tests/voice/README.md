# Voice checks

These speak to her real listening models with the Mac's own voices, so they need a Mac and her downloaded voice files.
Run one at a time: two at once slow each other down and give false misses. The spoken clips are kept in the temporary folder.

| Check | What it does | Time |
| --- | --- | --- |
| `VO=Samantha node tests/voice/stop.js` | "Orca", a pause, then "stop reading", said over her reading. Should stop 3 of 3 | about 1 minute |
| `VO=Samantha NM=Orca node tests/voice/calls.js` | Teaches her one voice, then calls her loudly, softly and with commands, and talks normally to catch false calls | about 1 minute |
| `node tests/voice/score.js` | How well calls and ordinary talk are told apart by sound alone | about 1 minute |
| `VO=Samantha node tests/voice/spellings.js` | What both listening models write for many ways of saying her name | a few minutes |

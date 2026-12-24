# Development log

## 2026-12-24, version 1.33.0

**Done**
- Tables are read as tables (`src/main/read/table.js`): the columns first, then each row with its column names. Before, tables on web pages were left out and
  tables in PDFs were read straight across as one long sentence.
- Web pages: the helper reports every row with its cells, their columns, merged cells and headings (kind `tr`). Tables only used for layout are read as ordinary text.
- PDFs: lines are cut at wide gaps (`bits`) and `grids()` finds the columns. Rows with much wrapped writing are read down each column. Word files go through
  textutil's HTML, which keeps tables. Pictures: the strip with a table is looked at a second time, twice as large, because whole columns were missed.
- "Read the table", "read the second table", "skip the table".

**Good to know**
- `value()` writes signs and money out in words for both voices. The spoken row differs from the words on screen, so `find` on a line holds the cells for following along.
- Crowded PDF tables without clear headings (example: Table 3 of "Attention is all you need") are still read as values without column names.

## 2026-12-23, version 1.32.1

**Done**
- The logbook's lettering is the real Special Elite (`src/renderer/fonts`, Apache 2.0), downloaded from Google Fonts with Rachel's OK.

## 2026-12-23, version 1.32.0

**Done**
- Rachel's pick is in the logbook: cover C13, pages P15 in the colours of style 22, lettering F10, scenes S2, pins T6, animals 60 (paper lanterns).
  On the desktop the animals stay the realistic ones (style 1, Fjord at dusk). All of it is one line of constants in `logbook.js`.
- Her echo, rings and bubbles are drawn as lines from a sea chart (style 12): fine cream over navy ink, so they show on light and dark desktops (`echo.js`, `fx.js`).
- `fish.js` and `styles.js` moved to `src/renderer`, shared by the app and the gallery. Wide lettering is set smaller on a cover, so the title keeps to its place.

## 2026-12-23, version 1.31.0

**Done**
- Treasures are enamel pins (`pins.js`): seven finds from the sea, five legends seen, six milestones. Places not earned yet are outlines. Worked out in
  `logbook.js` (`pins()`) from counts that were already kept, so nothing new is stored. Later finds of the same shell come in silver, gold, opal and black metal.
- The logbook has a page with a large picture for each legend, a page of finds and a page of pins. Pictures are drawn ahead, so turning a page does not hitch.
- Kelp, pebbles and ice she really swims with are drawn by `scenes.js`, the same code as the paintings. Kelp now lies along her and hangs down her sides.
- Gallery: 20 covers, 18 insides, 17 letterings, 10 scene looks (`tools/paint-scenes.js` paints them into `design/gallery/scenes`), 12 pin looks, and back and
  next buttons instead of drop-downs, with ten ready-made sets.
- Cover C13, pages P11, pins T1 and scenes S1 stand in until Rachel picks (constants in `logbook.js`; the scenes are copied to `src/renderer/pictures`).

**Good to know**
- No lettering is bundled yet: the app uses the Mac's own Noteworthy, sized to match. The gallery shows the real fonts.

## 2026-12-23, version 1.30.0

**Done**
- She shows when she cannot hear you, says why she read so little, hides when an app fills the screen, notices windows opening and your pointer.
- Prey comes by while you work, by season, hunted as Norwegian orcas hunt (`life.js`, `prey.js`, `carousel` and `sealhunt` in `actions.js`). What she
  catches hangs from her mouth, swings as she swims and goes down head first (`meal.js`).
- Five legendary moves, each recorded in wild orcas (`legends.js`). Sources, and what is only play: `docs/REAL-ORCAS.md`. The menu keeps the two apart.
- Her logbook is a book with pages that bend as you turn them (`book.js`). The same file draws the design gallery (`design/gallery`), so a
  pick there is two constants in `logbook.js`. Cover C1 and pages P2 stand in until Rachel picks.
- Every action moves with momentum: her place, her turn and her body gather and lose speed instead of starting and stopping at once (`flow`, `carry`,
  `turnBody` in `app.js`). Largest change of speed in one frame, average over twelve actions: place 169 to 55 px/s, turn 3.4 to 0.8 rad/s, body 5.1 to 0.6.
- Full frame rate until she has finished turning; before, it dropped to half as soon as she came to rest.
- `npm test`: the tests are in the project now.

**Good to know**
- Page turns ignore the Mac's Reduce motion on purpose: they move only when the reader turns them.

## 2026-12-22, version 1.29.0

**Done**
- She learns how you say her name, by its sound (`voice/name-sound.js`): menu, Teach her how you say Orca, or "Orca, learn my voice". Five times, once. The speech
  models do not know the name and write a short "Orca" as "okay", "orga" or "aka": only 39 of 156 ways of saying it were recognised. Kept in
  `name-sound.json`: numbers about the sound of that one word, never a recording.
- Without that, "Aka, can you read this" and other near-names count when a clear request follows, and soft speech is made louder before it is written down.
- Tested with computer voices that taught her first: 21 of 21 calls, down to a twentieth of normal loudness, no false calls in ordinary talk.

## 2026-12-22, version 1.28.2

**Fixed**
- "Orca", a short pause, "stop reading": she paused, then took it that nothing was meant for her and read on. After her name, or what may be it, she now
  listens for 4 more seconds without a break (`asr-worker.js`), and what is meant for her is decided in one place (`voice/meant.js`): a misheard
  name in front ("Okay. Stop reading.") is taken off, and a short sentence with "stop" in it stops her. Computer voices with pauses of 0.3, 1.2 and
  2.5 seconds: the old version lost some of them.
- Side effect: "okay" said to someone else while she reads can pause her for about 4 seconds.

## 2026-12-22, version 1.28.1

**Fixed**
- She read only the title of a course page (Cisco NetAcad): the lesson is a page inside the page, which was always skipped as an advert. Now such
  a page is read when it fills at least a third of the window and holds more words than what is around it (`innerPage` in `orca-read.swift`). A big window
  with under 200 letters of text is looked at instead.
- Her voice was soft: her own sound from the speakers counted as you starting to speak, and turned her down to 10% again and again. Now she drops to 45% for
  1.2 seconds, ever less often when it was not her name, and learns how loud her own sound is. In a simulated echo: soft 8% of the time, was 70%.

## 2026-12-20, version 1.28.0

**Done**
- She looks over every window you can see, on all screens, and reads the one your words are about (`read/screen.js`). Before, anything with
  "read" in it meant the window in front, so a question about a Spotify playlist read a chat. No part is guessed: when nothing
  on the screens fits, she says so.
- Spotify gives no text at all, so she looks at its window (on this Mac, in memory, never saved) and reads the open playlist from its first song,
  scrolling along and looking ahead while she reads. "What playlists do I have", "what song is this", "what is on my screen".
  Scrolling there needs a wheel event, which takes the pointer along for a moment; it is put back (`wheel` in `orca-read.swift`).
- Stopping her on the first call: when you start to speak over her, her own voice drops at once so yours comes through, and the ways
  "Orca" is misheard then ("okay stop", "or could") count. An unclear call only makes her pause; she carries on if you ask nothing.

**Limits:** songs are read from a picture, so a name is now and then misspelled, and long titles that Spotify cuts off stay cut off. She does
not open playlists herself.

## 2026-12-20, version 1.27.0

**Done**
- "Orca" alone calls and interrupts her; every request starts with her name, and after answering she waits for it again. It counts only
  when used as a name (start or end of a sentence), not when talking about orcas. The small model listens, the better one
  confirms doubtful cases (`voice/wake-words.js`, `wake-worker.js`). On by default, so the microphone stays open while
  she is not hidden and the Mac is unlocked. Any other talking no longer stops her (option in Settings, Listening).
- "Stop", "be quiet", "enough": silence at once, without an answer. Also: click her while she talks, or menu, Stop talking.
- Words in pictures (`read/picture.js`): in an article, chat or note she reads a picture's words in its place. "What does this picture
  say?" reads the biggest picture in view. A window with no readable text, and scanned PDFs, are read the same way. Only that piece of
  the window is looked at, on this Mac (macOS Vision), in memory, never saved. Needs Screen Recording. She does not describe photos in
  detail: at most its description or a few words macOS recognises.
- Menu cut to seven items; the rest is under Settings.

**Limits:** figures inside normal PDFs are not read; pictures a website marks as decoration are invisible to her.
**Not tested:** a real voice, Brave, Claude, Obsidian and Preview live.

## 2026-12-20, version 1.26.0

**Done**
- "Can you read this?" in any wording reads the window in front; naming the app is never needed. Other wordings go to her
  chat mind, which can answer `[do: read]`.
- She begins with what is visible, not at the top, and no longer asks first on long pages (menu option, now off).
  In a chat: the answer that fills most of the screen. Not an article: the words in view. Nothing in front: the next visible window.
- She scrolls every window she reads: web pages, notes, PDFs in a browser (by matching words), PDFs in Preview (scroll bar,
  by page and height), Mac text windows. A PDF asked for by name is opened in Preview first.
- If you scroll, she leaves the page alone for 7 seconds, then follows again (before: never again).
- Fixed: text scrolled off the top is reported as a 1 px strip and counted as visible; toolbar height was a fixed guess;
  Preview was asked for all its text (over 25 s), now only for page places.

**Tested in real windows (test pages, silent voice):** article 23/23 sentences in view, from the middle 23/23, chat-style page
23/23 twice, dashboard 17/18. **Simulated only:** Preview (40/40), the pause after you scroll, PDF and note matching (0 on a wrong page in
3 PDFs). **Not tested:** real Preview, Brave, Obsidian, Word, TextEdit; the Mac was locked, which blocks Accessibility.

## 2026-12-19, version 1.25.0

- Speak while she talks and she stops and listens, without "Hello Orca" (menu: Stop and listen when I speak, on by default). The microphone is open during her turn and the conversation after it. She tells your voice from her own by the words she is saying (`voice/turns.js`). With music playing only words like stop, wait or Orca count, so singers do not stop her. "Wow" or "mm-hm" does not stop her for long
- She waits for the end of your thought: about 1.3 s of silence, longer when the sentence is unfinished ("read the part about, um"), and at once for commands she knows
- She no longer goes back to reading by herself after you interrupt: she asks "Shall I carry on reading?" and stays quiet if you do not answer
- Reads from more places: the newest answer in Claude or ChatGPT (`read/chat.js`), PDFs open in Preview, the browser or Obsidian, or by name ("the PDF called ..."), and Word, RTF, OpenDocument and text files (`read/file.js`). "Read page five". A web PDF is fetched once more from its own address and deleted after reading
- Fix: the first words after she noticed you could be lost
- Tested: interrupting with five computer voices, her own voice leaking back at four levels, a pause mid-sentence, a singer, a knock; three public PDFs; picking in the real Claude window (by counts). Not yet: a real voice over real speakers, Preview, Word, ChatGPT, a web PDF
- Limits: at most 400 pages of a PDF, scanned PDFs have no words to read, PDFs do not scroll along

## 2026-12-19, version 1.24.0

- Reads only the part you want: "only read the pricing section", "start at the conclusion", "the second part", "the first two paragraphs", "everything except the background", "just the main points" (each heading and the sentence its part opens with). Works while she reads too. Your words are matched to headings, then to paragraphs, with plain rules on this Mac (`read/where.js`)
- Asks instead of guessing: on a page over about 900 words, when no part fits, or when two fit, she names the parts and listens for your answer. Also in the menu: Read to me, Start at. Can be turned off
- "Hello Orca" (`voice/wake-worker.js`): menu, off by default because the microphone stays open. She falls quiet, takes the rest of your sentence, and goes back to reading if you say nothing more. Uses the two listening models already installed. Not while hidden or with the Mac locked
- Spotify goes down to a fifth of your volume while you or she talk (`duck.js`), through the Spotify app (macOS asks once), or the web connection when music plays elsewhere
- Fix: asking to read twice in a row cancelled the first request
- Tested: request wording, reading flow against a simulated page, wake phrase with five computer voices (20 of 20 in quiet; 18 of 20 woke with quiet speech behind, 11 of 20 with loud speech), 30 phrases that should not call her (0 accepted), Spotify logic against a stand-in. Not yet: a real voice, real speakers and microphone, real Spotify, a live page

## 2026-12-19, version 1.23.1

- Fix: in Obsidian she read the status bar ("2 backlinks, 6 properties…") instead of the note. The open note is now read from its file, without Markdown signs, properties, code or pictures. Notes in a Private folder are refused
- Fix: a request to read that the app did not recognise went to her brain, which took a screenshot. More ways of asking are understood, and reading never goes through a picture
- A few labels no longer count as an article. If the front window has none, she tries the browser window behind it

## 2026-12-19, version 1.23.0

- She reads articles to you: say "read this article for me" (Control + Option + V first), press Control + Option + R, or use the menu, **Read to me**. She works out what is the article and leaves out menus, ads, captions, comments and "related" lists. Select text first and she reads only that
- The words come from macOS Accessibility, like VoiceOver: no screenshots. They are spoken on your Mac and go nowhere else, not to her mind and not to the log. Her reader (`native/orca-read.swift`) can read a window and scroll it; it cannot click or type. Password managers, private windows and sign-in pages are refused
- The page scrolls along with her. Scroll it yourself and she keeps reading but leaves the page alone until you say "follow along"
- While she reads: Control + Option + R pauses and continues, Control + Option + Left/Right goes back or skips a paragraph. Or press Control + Option + V and say pause, continue, skip, next section, go back, slower, faster, stop
- New clearer voice (Kokoro, five to choose from) and more accurate listening (Parakeet 0.6B). Menu, **Her voice**: pick a voice and speed, or go back to her first voice
- Pronunciation: sentences are turned into exact sounds first (`pronounce.js`), with numbers, acronyms, word endings and names. Words missing from the dictionary are sounded out by rules learned from it (`tools/make-sounds.js`). Menu, Her voice, **Teach her a word**
- Tested: what she picks on real news, blog and Wikipedia pages in Chromium; reading, pausing, skipping and scrolling against a simulated page. Not yet: a live Brave window, a real voice at the mic

## 2026-12-10, version 1.22.0

- She understands requests in any wording: when a phrase is not one the app knows, her brain answers with an action tag and the app carries it out. Never from screen text
- Her body follows her mind: she wakes and turns to you when you speak, swims where you ask (including your laptop screen), sleeps, dances and does tricks
- Playlists by name ("play my chill playlist") or "change the playlist". Needs one Spotify reconnect. Playlist names are matched in the app and never sent to her brain
- "Have a look and give me ideas" opens the screen preview; you still choose what is sent
- Her instructions live outside this repo (Hermes `SOUL.md`, "Doing things")
- Tested: live brain with sample sentences, movement in a hidden window, playlist matching with a stand-in. Not yet: live Spotify playlists, two screens, a real voice

## 2026-12-10, version 1.21.0

- Music by asking understands more ways of saying it ("could you help me skip the song?"), adds volume up and down (Spotify, or the Mac if Spotify cannot), and opens Spotify if it is closed when you ask to play
- Choosing a particular song or artist is not supported yet

## 2026-12-10, version 1.20.2

- Quicker replies out loud: her voice loads while you talk or while she thinks, she waits 0.55 s of silence instead of 0.8 s, and a long first sentence starts at its first comma
- She talks a bit faster (1.18 instead of 1.05)
- Fix: her voice silently skipped words it did not know ("that's", "what's", numbers, curly apostrophes). They are now rewritten for speaking only
- Words now appear as she says them, piece by piece
- No more microphone, ear or "Listening…" signs: while she listens there are only her aura and waves
- Ask her, by voice or typing, to skip, go back, pause or play ("skip this song"). Uses your existing Spotify connection

## 2026-12-10, version 1.20.1

- Fix: the signed Mac app could not ask for the microphone (hardened runtime without the audio entitlement), so listening never worked there. Added `tools/entitlements.mac.plist`

## 2026-12-10, version 1.20.0

- Hands-free conversation: Control + Option + V starts it. She listens, answers aloud, then listens again by herself. The microphone is closed while she speaks
- It ends when you press the keys again, say goodbye ("bye", "stop listening", "that's all"), say nothing twice in a row, hide her, or after 10 minutes
- During a conversation she does not offer memories, so no box interrupts you ("remember that …" still asks)
- Tested with a stand-in microphone and brain; not yet with a real voice at the mic

## 2026-12-10, version 1.19.0

- Her memory, started small and yours. Say "remember that …" and she asks you first; she may also offer one at the end of a reply (at most once every 3 minutes, and she stops offering after 3 refusals). Every memory needs your yes
- Stored in one file in her own data folder (`memory/memories.json`, owner-only), up to 40 short facts. Passwords, keys and card numbers are refused. Offers are never taken from screen text she was shown
- Menu, **Her memories…**: see everything, forget one, or forget everything
- She is told the facts as a note before each chat, marked as facts and not orders. Her Hermes personality file was updated to match (the old one is kept as `SOUL.md.bak-before-memory`)

## 2026-12-10, version 1.18.0

- Looking at your screen, only when you ask: Control + Option + L (this window) or the menu (this window, or the whole screen)
- One picture is taken, the words are read on your Mac with macOS's own text reader (nothing installed), the picture is deleted, and a window shows exactly what she would receive. You can edit it. Only the words you approve are sent; the picture never is
- Skipped: password managers, private/incognito windows, sign-in and payment pages. Whole-screen looks are refused if a password manager or private window is open. Passwords, keys, card numbers and similar are replaced with [hidden]
- Fix found in testing: the text reader crashed on every real screen (wrong call arguments)
- Signed builds: `tools/make-signing-cert.sh` makes a local certificate, then `npm run app:mac:signed`. macOS then keeps the screen and microphone permissions across rebuilds

## 2026-12-09, version 1.17.0

- Her voice: she speaks her replies aloud (KittenTTS, voice 1) and her mouth moves with the sound. Menu: Speak her replies
- Listening: Control + Option + V, then speak. A sign shows while the microphone is on; it stops when you finish a sentence (or after 12 seconds of silence). What she heard is shown, then she answers. Nothing is recorded
- Everything runs on your Mac. The voice files (about 140 MB) are installed on request with `npm run voice:install`, which asks first and checks each download against a fixed checksum
- Talking over her stops her

## 2026-12-09, version 1.16.0

- Talk to her: Control + Option + T (or the menu, Talk to her) opens a small line next to her. Type, press Enter, and her answer comes back through the echo field, with her mood
- She is connected to her own chat-only Hermes on this Mac (127.0.0.1 only). Menu, Connect her mind: pick the .env.orca file once. The key is kept encrypted by macOS and never stored as plain text
- What you type and what she says is not written to the log, and not saved. She follows the conversation only while the app is open
- While she thinks, a few quiet rings appear. If she can't be reached she says so in her own words

## 2026-12-09, version 1.15.1

- Beat bars on the music card: a row of lit bars that bounce while a song plays and settle when paused. They are decoration, not the real audio (Spotify does not share it). The fish on the progress line stays
- The echo field is calmer: at most three rings of two lines, so five or six lines at once

## 2026-12-09, version 1.15.0

- Reminders (water, posture, break) now appear in the echo field: a glowing symbol and the words hanging in rings of light, until you click her
- The music card has no panel any more: words in the water, rings behind it that go livelier while a song plays, a fish swimming along the progress line, and the note in a liquid-glass disc
- Echolocation is three soft rippling ribbons; the fish she chases is a glowing pearl fish with a swaying tail and bubbles
- Removed the old white thought pill and the glass card styling

## 2026-12-09, version 1.14.1

- Echo field rings are softer: wavering, tapered ribbons with a soft bloom that spread slowly and irregularly, instead of crisp even arcs. The caption style is unchanged

## 2026-12-09, version 1.14.0

- The echo field: how her words will look. Thin rings of light spread from her head like sound underwater, with the words hanging inside them. No bubble, border or tail
- Look only: nothing speaks through it yet. Right-click her, Expressions, Echo message (preview) to see it
- Added sherpa-onnx-node for the coming voice (not used yet)

## 2026-12-09, version 1.13.0

- Glass skin

## 2026-12-09, version 1.12.2

- The whale emoji in the Spotify messages is now the orca emoji

## 2026-12-09, version 1.12.1

- After the stare she reverses down tail first, then swims back in from the side

## 2026-12-09, version 1.12.0

- Menu Spyhop is now a stare: she dives away, rises huge from the bottom edge showing only her
  front, and watches you. The small spyhop she does by herself is unchanged

## 2026-12-09, version 1.11.1

- Breach: body bowed and belly up at the top of the leap

## 2026-12-09, version 1.11.0

- Follow my pointer now reacts like a desktop pet: notices, chases, waits, dozes, wakes
- Her body follows the path she is guided on: long swims arch up and over, and turning back
  takes her over the top, belly up, until she rolls upright. The timed roll of 1.10.0 is gone
- Swims with momentum: strong beats, then a glide, and coasts to a stop
- The long arch is shaped like a breach: body bowed, belly up at the top
- Her back curves with the turn (`uArch` in the shader)
- Following now ends after 3 minutes, or 90 seconds of a resting pointer (was 1 minute)

## 2026-12-09, version 1.10.0

- Follow my pointer: she swims belly up for stretches while moving, and rights herself to stop

## 2026-12-09, version 1.9.2

- Icon redrawn as a flat leaping orca, glowing blue on navy; the menu bar uses the same shape

## 2026-12-09, version 1.9.1

- New, cuter app and menu bar icons, drawn in `assets/source`
  (`npx electron tools/make_icons.js` redraws every size)
- `npm audit fix`: cleared the critical `cross-spawn` warning. `tar` (high, build tool only)
  stays: its fix is only in tar 8, which electron-builder does not accept yet

## 2026-12-09, version 1.9.0

- Head reshaped toward a real orca: blunt rounded snout, slimmer tapered chin, smoother
  forehead and eye patches (realistic, hologram and ASCII skins)
- Tail stroke raised to about 0.2 body lengths top to bottom (it was 0.05 to 0.12); the head
  now answers with a small movement; flippers make small slow adjustments
- Head smoothing runs once when the model loads (about a quarter of a second in Node)
- Not rigged: she has no joints or bones, so this is an approximation of orca anatomy.
  The skeleton skin still draws bones inside the dorsal fin and flukes, which real orcas lack

## 2026-12-09, version 1.8.0

- Follow my pointer: started from the menu, stops on a click or after a minute

## 2026-12-09, version 1.7.0

- Electron 33.4.11 to 45.6.1. 36 s samples: 18% of one core and 418 MB from source, 25% and
  388 MB as the built app (1.6.0 was about 20% and 340 MB)
- Electron now fetches its engine in a separate step (`npm run engine`)
- Focus timer: she naps while you work and celebrates at the end
- Reminders: she stares, tilts her head slowly and thinks of water, posture and break until clicked

## 2026-12-09, version 1.6.0

- 20 more movement actions; menu grouped into Swim, Tricks, Expressions, Rest
- Tail slap moves only the tail (own bend in the shader)
- Moods (night, music, welcome back) and a hide shortcut, Control + Option + O
- Mac app build with "Open at login"
- Removed the particle and wireframe skins, unused routines and test code, and the log noise

## 2026-12-09, version 1.5.2

- Jaw looks more natural: closes under the upper lip, opens a little less wide

## 2026-12-09, version 1.5.0 (1.4.0 and its follow-ups)

- Actions menu with orca behaviours (`actions.js`)
- She does the quieter ones on her own while resting
- Mouth now closes fully; opens with a head tilt when clicked
- Crosses between monitors without being cut off: a temporary second window draws the part
  that has crossed, then the main window moves over
- Water effects tried, then removed (along with the bubble ring action): not liked.
  Only echolocation arcs, sleep z's and the fish are drawn
- Only the head tilts now (done in the shader); longer camera lens so she looks alike on both screens

## 2026-12-09, version 1.3.1 (first real run feedback)

- First run on the Intel MacBook Pro: she appears; the menu bar icon was not found
- Measured on 1.3.0: about 22-67% of one CPU core and 850 MB memory (snapshots)
- Textures 8192px to 2048px; Eco / Balanced / Smooth setting; lower default resolution
- Right-click menu; Mac template icon; music card only when a song is playing
- Depth: swims far and near, noses up and down when climbing; skin colours tuned
- New ASCII code skin
- Particle dots were drawn twice as big after the resolution change; fixed
- Measured 1.3.1 (Balanced, realistic skin, 36 s): about 20% of one core, 340 MB.
  The 1.3.0 copy running alongside: 28%, 867 MB. GPU load not measured separately.

## 2026-12-09, version 1.3.0

**Done**
- Two new models (realistic orca, skeleton); old Sketchfab model removed
- Five skins with a menu, remembered between starts; jaw opens when clicked
- Models shrunk from ~2 million triangles each with `tools/shrink_glb.py`
- Card now sits above the head, not the tail
- Licence requiring credit, and a thanks list

**Tested:** shaders compile and link in a browser; shrunk models and closed jaws checked in
test renders. **Not tested:** the app itself has not been run.

**Pending:** first real run, performance measurements, Electron upgrade, appearance sliders,
multiple monitors, full-screen detection.

## 2026-12-09, version 1.2.0

**Done (syntax-checked only, not yet run)**
- macOS support: menu bar app, Mac icon, settings folder, first-click handling
- Fixes: pearl skin toggle, contact shadow, Spotify buttons closing the card, drag release,
  drawn position vs. logical position
- Behaviour: real corner resting, stays where dropped, hide (focus mode), lower frame rate
- Project reorganised; generated `bundle.js` no longer committed

**Decisions**
- Keep Electron and Three.js.
- New look: realistic orca with subtle cyberpunk lines; hologram effects done in code.
- Keep the current model until the new one is approved.

**Pending**
- First real run on the Intel MacBook Pro, then CPU, GPU and memory measurements
- Upgrade Electron (33 is old)
- New realistic model and skeleton skin
- Appearance presets, settings panel, multiple monitors, full-screen detection
- Jaw rig for mouth and teeth

**Security notes**
- The Spotify token is stored as plain text; move to Electron `safeStorage`.
- Screenshots of the desktop must not be committed (`shot-*.png` is ignored).
- A future Hermes link should only send display states, never run commands.

**Performance measurements**
- None yet.

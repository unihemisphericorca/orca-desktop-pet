# Development log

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

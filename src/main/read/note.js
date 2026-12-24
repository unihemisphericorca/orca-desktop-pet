// Obsidian: the note itself is an editor, and only the lines on screen exist in the window. So the open note is read
// from its file in the vault, as plain words without the Markdown signs. Read only, and never from a Private folder.
const fs = require('fs');
const path = require('path');
const os = require('os');

const CONFIG = path.join(os.homedir(), 'Library', 'Application Support', 'obsidian', 'obsidian.json');
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };

// the note in front. The window title ("Note - Vault - Obsidian 1.9") must agree with what the vault says is open.
function openNote(title, config = CONFIG) {
  const m = /^(.+) - (.+?) - Obsidian\b/.exec(String(title).normalize('NFC'));
  if (!m) return null;
  const [, name, vaultName] = m;
  const vault = Object.values((json(config) || {}).vaults || {}).map((v) => v.path).find((p) => p && path.basename(p).normalize('NFC') === vaultName);
  if (!vault) return null;
  const work = json(path.join(vault, '.obsidian', 'workspace.json')) || {};
  const open = [];
  (function walk(n) {
    if (!n || typeof n !== 'object') return;
    const f = n.state && n.state.state && n.state.state.file;
    if (f) { if (n.id === work.active) open.unshift(f); else open.push(f); }
    (n.children || []).forEach(walk);
  })(work.main);
  const same = (f) => (path.basename(f, '.md').normalize('NFC') === name && f.endsWith('.md')) || (/\.pdf$/i.test(f) && [path.basename(f), path.basename(f).slice(0, -4)].some((x) => x.normalize('NFC') === name));
  const rel = [...open, ...(work.lastOpenFiles || [])].find(same);
  if (!rel) return null;
  const file = path.resolve(vault, rel);
  if (!file.startsWith(path.resolve(vault) + path.sep)) return null;
  if (rel.split('/').some((p) => /^private$/i.test(p))) return { private: true };
  return /\.pdf$/i.test(file) ? { file, name, pdf: file } : { file, name, vault: path.resolve(vault) };
}

const { blocksOf } = require('./table');
const RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;                        // the line under a table's headings
const cells = (s) => s.trim().replace(/^\||\|$/g, '').replace(/\\\|/g, '¦').split('|').map((c) => c.replace(/¦/g, '|').replace(/<br\s*\/?>/gi, ', ').trim());

const inline = (s) => s
  .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '')                                    // pictures and embeds
  .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (_m, t) => t.split('/').pop().replace(/#\^?/g, ' '))
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\^[^\]]+\]/g, '')
  .replace(/<[^>\n]+>/g, '').replace(/%%.*?%%/g, '').replace(/(?:^|\s)\^[\w-]+$/g, '')
  .replace(/(\*\*|__|~~|==)(.+?)\1/g, '$2').replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,;:!?]|$)/g, '$1$2').replace(/`([^`]+)`/g, '$1')
  .replace(/(^|\s)#([\p{L}][\w/-]*)/gu, '$1$2').replace(/\s+/g, ' ').trim();

// Markdown to the same kind of blocks a page gives: { kind, l, text }
// picture: finds the file of a picture in the note, so the words in it can be read too
function noteBlocks(md, name, picture = null) {
  const lines = md.replace(/\r/g, '').replace(/^\uFEFF?---\n[\s\S]*?\n---(?:\n|$)/, '').replace(/%%[\s\S]*?%%/g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const out = [];
  let para = [], fence = null;
  const push = (kind, text, l = 0) => { const t = inline(text); if (/[\p{L}\p{N}]/u.test(t)) out.push({ i: -1, kind, l, text: t }); };
  const flush = () => { if (para.length) push('p', para.join(' ')); para = []; };
  const bare = (l) => String(l || '').replace(/^\s*(?:>\s?)+/, '');
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    const f = /^\s*(```+|~~~+)/.exec(raw);
    if (fence) { if (f && f[1].startsWith(fence)) fence = null; continue; }                  // code is not read
    if (f) { flush(); fence = f[1]; continue; }
    const s = raw.replace(/^\s*(?:>\s?)+/, '').replace(/^\[![\w-]+\][+-]?\s*/, '');
    if (picture) for (const m of s.matchAll(/!\[\[([^\]|#]+)[^\]]*\]\]|!\[[^\]]*\]\(<?([^)>]+)>?\)/g)) { const f = picture((m[1] || m[2]).trim()); if (f) { flush(); out.push({ i: -1, kind: 'img', l: 0, text: '', file: f, alt: '' }); } }
    if (!s.trim() || /^\s*([-*_]\s*){3,}$/.test(s)) { flush(); continue; }
    if (s.includes('|') && bare(lines[n + 1]).includes('|') && RULE.test(bare(lines[n + 1])) && !RULE.test(s)) {       // a table: headings, a line, then the rows
      flush();
      const rows = [cells(s).map((t) => ({ t: inline(t), h: 1 }))];
      for (n += 2; n < lines.length && bare(lines[n]).includes('|') && bare(lines[n]).trim(); n++) rows.push(cells(bare(lines[n])).slice(0, rows[0].length).map((t) => ({ t: inline(t) })));
      n--;
      out.push(...(blocksOf(rows) || rows.map((r) => ({ i: -1, kind: 'li', l: 0, text: r.map((x) => x.t).filter(Boolean).join(', ') })).filter((b) => b.text)));
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(s);
    if (h) { flush(); push('h', h[2], h[1].length); continue; }
    const li = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?(.*)$/.exec(s);
    if (li) { flush(); push('li', li[1]); continue; }
    para.push(s.trim());
  }
  flush();
  if (out.some((b) => b.kind !== 'img') && !(out[0].kind === 'h' && out[0].text.toLowerCase() === name.toLowerCase()) && !(out[0].kind === 'h' && out[0].l === 1)) out.unshift({ i: -1, kind: 'h', l: 1, text: name });
  return out;
}

// a picture named in a note: beside the note, from the top of the vault, or anywhere in it by name. Never from Private
function pictureIn(vault, note) {
  let all = null;
  return (name) => {
    let rel = name; try { rel = decodeURIComponent(name); } catch (_) { /* a plain % */ }
    if (!/\.(?:png|jpe?g|webp|gif|heic|tiff?|bmp)$/i.test(rel) || /^\w+:/.test(rel)) return null;
    const ok = (f) => f.startsWith(vault + path.sep) && !path.relative(vault, f).split(path.sep).some((p) => /^private$/i.test(p) || p.startsWith('.')) && fs.existsSync(f);
    const near = [path.resolve(path.dirname(note), rel), path.resolve(vault, rel)].find(ok);
    if (near) return near;
    if (!all) { all = new Map(); (function walk(d, deep) { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of l) { if (e.name.startsWith('.') || /^private$/i.test(e.name)) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (deep < 8) walk(f, deep + 1); } else if (!all.has(e.name)) all.set(e.name, f); } })(vault, 0); }
    return all.get(path.basename(rel)) || null;
  };
}

function readNote(title) {
  const n = openNote(title);
  if (!n || n.private || n.pdf) return n;
  return { name: n.name, blocks: noteBlocks(fs.readFileSync(n.file, 'utf8'), n.name, pictureIn(n.vault, n.file)) };
}

module.exports = { readNote, openNote, noteBlocks };

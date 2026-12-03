// Live pixel office: reads Claude Code transcripts and streams each session's state to the browser.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert';
import { STAFF, staffKey, jobState, isBusy } from './bot.js';

const ROOT = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
const PORT = Number(process.env.PORT || 4777);
const ACTIVE_MS = 15 * 60_000; // sessions untouched longer than this leave the office
const IDLE_MS = 90_000;        // no transcript writes for this long = idle
const WAIT_MS = 20_000;        // shortcut: a tool call with no result after 20s is shown as "waiting" (usually a permission prompt), but a slow command looks the same; upgrade by reading hook events if that matters
const TAIL_BYTES = 128 * 1024;

const TOOL_STATE = {
  Edit: 'typing', Write: 'typing', NotebookEdit: 'typing', MultiEdit: 'typing',
  Read: 'reading', Grep: 'reading', Glob: 'reading', WebFetch: 'reading', WebSearch: 'reading', LSP: 'reading',
  Bash: 'running', PowerShell: 'running', Agent: 'delegating', Task: 'delegating',
};

function detail(name, input = {}) {
  const v = input.file_path || input.notebook_path || input.pattern || input.command || input.url || input.query || input.description || input.prompt || '';
  const s = String(v);
  const short = input.file_path || input.notebook_path ? path.basename(s) : s.replace(/\s+/g, ' ');
  return short.length > 48 ? short.slice(0, 47) + '…' : short;
}

// Pure: entries (parsed JSONL, oldest first) + file age -> {state, tool, text}
export function deriveState(entries, ageMs) {
  const last = [...entries].reverse().find(e => e.type === 'assistant' || e.type === 'user');
  if (!last) return { state: 'idle', tool: '', text: '' };
  const content = Array.isArray(last.message?.content) ? last.message.content : [];
  if (last.type === 'assistant') {
    const use = [...content].reverse().find(c => c.type === 'tool_use');
    if (use) {
      const tool = use.name.split('__').pop(); // mcp__server__tool -> tool
      if (ageMs > WAIT_MS) return { state: 'waiting', tool, text: detail(use.name, use.input) };
      return { state: TOOL_STATE[use.name] || 'working', tool, text: detail(use.name, use.input) };
    }
    if (ageMs > IDLE_MS) return { state: 'idle', tool: '', text: '' };
    const t = content.find(c => c.type === 'text');
    if (t) return { state: 'talking', tool: '', text: t.text.replace(/\s+/g, ' ').slice(0, 48) };
    return { state: 'thinking', tool: '', text: '' };
  }
  // user turn: a prompt or a tool result, so the model is working on it
  if (ageMs > IDLE_MS) return { state: 'idle', tool: '', text: '' };
  return { state: 'thinking', tool: '', text: '' };
}

function readTail(file, size) {
  const fd = fs.openSync(file, 'r');
  try {
    const start = Math.max(0, size - TAIL_BYTES);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift(); // first line is cut in half
    return lines.flatMap(l => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });
  } finally { fs.closeSync(fd); }
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

function scan() {
  const now = Date.now();
  const workers = [];
  let projects = [];
  try { projects = fs.readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isDirectory()); } catch { return workers; }
  for (const p of projects) {
    const dir = path.join(ROOT, p.name);
    let names = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names.filter(n => n.endsWith('.jsonl'))) {
      const sid = n.slice(0, -6);
      const file = path.join(dir, n);
      const st = fs.statSync(file, { throwIfNoEntry: false });
      if (!st || now - st.mtimeMs > ACTIVE_MS) continue;
      const entries = readTail(file, st.size);
      const cwd = [...entries].reverse().find(e => e.cwd)?.cwd || p.name;
      const title = [...entries].reverse().find(e => e.customTitle || e.summary); // shortcut: only looks in the tail, so an old title can be missed; falls back to the project name
      workers.push({ id: sid, parent: null, project: path.basename(cwd), name: title?.customTitle || title?.summary || path.basename(cwd), role: 'main', ...deriveState(entries, now - st.mtimeMs) });

      const subDir = path.join(dir, sid, 'subagents');
      let subs = [];
      try { subs = fs.readdirSync(subDir).filter(f => f.endsWith('.jsonl')); } catch { continue; }
      for (const s of subs) {
        const sfile = path.join(subDir, s);
        const sst = fs.statSync(sfile, { throwIfNoEntry: false });
        const meta = readJson(sfile.replace(/\.jsonl$/, '.meta.json')) || {};
        if (!sst || meta.finished || now - sst.mtimeMs > ACTIVE_MS) continue;
        workers.push({ id: s.slice(0, -6), parent: sid, project: path.basename(cwd), name: meta.description || 'Subagent', role: meta.agentType || 'subagent', ...deriveState(readTail(sfile, sst.size), now - sst.mtimeMs) });
      }
    }
  }
  return workers;
}

function selfTest() {
  const tu = (name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
  assert.equal(deriveState([], 0).state, 'idle');
  assert.deepEqual(deriveState([tu('Edit', { file_path: 'C:/a/b/app.js' })], 1000), { state: 'typing', tool: 'Edit', text: 'app.js' });
  assert.equal(deriveState([tu('Bash', { command: 'npm test' })], WAIT_MS + 1).state, 'waiting');
  assert.equal(deriveState([tu('Grep', {}), { type: 'user', message: { content: [{ type: 'tool_result' }] } }], 500).state, 'thinking');
  assert.equal(deriveState([{ type: 'assistant', message: { content: [{ type: 'text', text: 'done' }] } }], IDLE_MS + 1).state, 'idle');
  assert.equal(deriveState([{ type: 'assistant', message: { content: [{ type: 'text', text: 'hi' }] } }, { type: 'attachment' }], 10).state, 'talking');
  // bot staff: newest event wins, reply steps map to the same employee, done and stale jobs free the desk
  const jobs = new Map();
  for (const ev of [{ task: '/hapus', s: 'start', t: 10 }, { task: 'hapus_ya', s: 'wait', t: 20 }, { task: '/hapus', s: 'start', t: 5 }, { task: '/xyz', s: 'start', t: 30 }]) jobState(jobs, ev);
  assert.deepEqual([...jobs], [['hapus', { s: 'wait', t: 20 }]]);
  assert.equal(isBusy(jobs.get('hapus'), 1000), true);
  assert.equal(isBusy(jobs.get('hapus'), 20 + 10 * 60_000), false);
  assert.equal(isBusy(jobState(jobs, { task: 'hapus', s: 'done', t: 40 }).get('hapus'), 50), false);
  assert.equal(staffKey('/start'), 'bantuan');
  assert.equal(STAFF.length, new Set(STAFF.map(s => s[1])).size); // every employee has their own name
  console.log('self-test ok');
}

if (process.argv.includes('--selftest')) { selfTest(); process.exit(0); }

const page = path.join(import.meta.dirname, 'index.html');
const clients = new Set();
let lastJson = '[]';
setInterval(() => {
  const json = JSON.stringify(scan());
  if (json === lastJson) return;
  lastJson = json;
  for (const res of clients) res.write(`data: ${json}\n\n`);
}, 1500);

http.createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${lastJson}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.url === '/bot.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(import.meta.dirname, 'bot.js')).pipe(res);
  }
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(page).pipe(res);
  }
  res.writeHead(404).end();
}).listen(PORT, '127.0.0.1', () => console.log(`Office open at http://127.0.0.1:${PORT}`)); // loopback only: tool inputs can hold private paths and commands

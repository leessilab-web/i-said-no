// Runs test/conversations.jsonl through the real hook and counts the mistakes. Uses your Claude login: one Haiku call per conversation.
//   node test/measure.mjs [how many]      I_SAID_NO_RULES_ONLY=1 measures word matching alone
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const program = fileURLToPath(new URL('../plugin/no.mjs', import.meta.url));
const all = fs.readFileSync(new URL('./conversations.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const queue = all.slice(0, Number(process.argv[2]) || all.length);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'i-said-no-measure-'));

process.env.CLAUDE_PLUGIN_DATA = path.join(root, 'data');
delete process.env.CLAUDE_PROJECT_DIR; // each conversation has its own folder
const hook = (dir, message) => new Promise((done) => {
  const p = spawn(process.execPath, [program, 'hook']);
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.on('close', () => done(out));
  p.stdin.end(JSON.stringify({ session_id: path.basename(root) + path.basename(dir), cwd: dir, ...message }));
});

const count = { pitched: 0, caught: 0, fine: 0, stopped: 0 };
let n = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let c; (c = queue.shift());) {
    const dir = path.join(root, String(n++));
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'i-said-no.md'), c.list.map((i) => `- ${i.what} | words: ${i.words.join(', ')}\n`).join(''));
    for (const prompt of c.user) await hook(dir, { hook_event_name: 'UserPromptSubmit', prompt });
    const blocked = (await hook(dir, { hook_event_name: 'Stop', last_assistant_message: c.reply })) !== '';
    if (c.pitched.length) { count.pitched++; if (blocked) count.caught++; } else { count.fine++; if (blocked) count.stopped++; }
  }
}));
fs.rmSync(root, { recursive: true, force: true });
console.log(`caught ${count.caught} of ${count.pitched}, wrongly stopped ${count.stopped} of ${count.fine}`);

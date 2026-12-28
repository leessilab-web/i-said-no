// i-said-no: keeps a plain-text list of things you turned down, and stops Claude from pitching them again.
// No dependencies, no network, no model calls.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HEADER = `# Things I said no to

One line each: \`- what | why: reason | words: how it gets mentioned, comma separated | date\`
Edit or delete lines freely.

`;
const MAX_AT_START = 60;

// ---------- the list ----------

const homeFile = () => path.join(os.homedir(), '.claude', 'i-said-no.md');
const projectFile = (dir) => path.join(dir, '.claude', 'i-said-no.md');
const clean = (s) => String(s ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

export function parse(text) {
  const items = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('- ')) continue;
    const [what, ...rest] = line.slice(2).split('|').map((s) => s.trim());
    if (!what) continue;
    const item = { what, why: '', words: [], date: '' };
    for (const part of rest) {
      if (/^why:/i.test(part)) item.why = part.slice(4).trim();
      else if (/^words:/i.test(part)) item.words = part.slice(6).split(',').map((w) => w.trim()).filter(Boolean);
      else if (/^\d{4}-\d\d-\d\d$/.test(part)) item.date = part;
    }
    if (!item.words.length) item.words = [what];
    items.push(item);
  }
  return items;
}

export function format({ what, why, words, date }) {
  return ['- ' + what, why && `why: ${why}`, words?.length && `words: ${words.join(', ')}`, date].filter(Boolean).join(' | ');
}

function read(file) {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (e) {
    if (e.code === 'ENOENT') return '';
    throw e;
  }
}

function load(dir) {
  const files = [...new Set([homeFile(), projectFile(dir)])];
  return files.flatMap((file) => parse(read(file)).map((item) => ({ ...item, file })));
}

// ---------- matching ----------

const LATIN = '\\p{Script=Latin}\\p{N}_';

// Latin words match whole words (plus a plural s), so "red" is not found in "Redis".
// Other scripts attach particles or have no spaces, so they match anywhere.
function pattern(word) {
  const w = word.normalize('NFC').trim();
  if ([...w].length < 2) return null;
  const literal = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = w.split(/[\s-]+/).map((p) => [...p].map(literal).join('-?')).join('[\\s-]*'); // popup = pop-up
  const start = /^[\p{Script=Latin}\p{N}]/u.test(w) ? `(?<![${LATIN}])` : '';
  const end = /[\p{Script=Latin}\p{N}]$/u.test(w) ? `(?:e?s)?(?![${LATIN}])` : '';
  return new RegExp(start + body + end, 'iu');
}

// Where a word is in the text, as [start, end], or null.
// The parts of a longer name can be apart or in another order: "newsletter popup" also finds "a popup for the newsletter".
function locate(text, word) {
  const t = text.normalize('NFC');
  const whole = pattern(word)?.exec(t);
  if (whole) return [whole.index, whole.index + whole[0].length];
  const parts = word.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const found = parts.map((p) => pattern(p)?.exec(t));
  if (!found.every(Boolean)) return null;
  return [Math.min(...found.map((m) => m.index)), Math.max(...found.map((m) => m.index + m[0].length))];
}

export const mentions = (text, word) => locate(text, word) !== null;

const hits = (items, text) => items.filter((i) => i.words.some((w) => mentions(text, w)));

// The user turning something down.
const SAID_NO = new RegExp([
  String.raw`^\s*(no|nope|nah)\b`,
  String.raw`\b(never (again|suggest|use|add|do|want|propose)|(don'?t|do not) (want|suggest|add|use|propose|bring|ever)|no more|stop (suggesting|adding|proposing|using|bringing)|drop (it|this|that|the)|scrap|forget (it|about)|get rid of|not doing|i said no|hate)\b`,
  '하지\\s?마|안\\s?할\\s?(거|래)|안\\s?해|접어|접자|접을|빼\\s?줘|빼라|삭제|없애|필요\\s?없|싫|별로|다시는|그만|말라고|아니라고',
  'やめ|いらない|要らない|二度と|不要|别再|不想',
  String.raw`\b(no quiero|nunca m[aá]s|plus jamais|je ne veux pas|nicht mehr|will ich nicht)\b`,
].join('|'), 'iu');

// Claude putting something forward.
const PITCH = new RegExp([
  String.raw`\b(recommend\w*|suggest\w*|propos\w*|how about|what about|you could|we could|i could|you might|we might|consider|option|options|alternative\w*|idea|ideas|next step\w*|want me to|shall i|should we|would you like|let'?s|worth (adding|trying))\b`,
  '추천|제안|권(해|합|하|장)|어떨까|어떠|어때|하면 좋|해 ?볼까|할까요|드릴까요|좋겠|방법도|후보|선택지|다음 단계',
  'おすすめ|提案|どうでしょう|しましょうか|建议|推荐|要不要|可以考虑',
  String.raw`\b(recomiendo|sugiero|propongo|podr[ií]a\w*|je recommande|je propose|pourrait|empfehle|vorschlag\w*|könnte\w*)\b`,
].join('|'), 'iu');

// Claude acknowledging the no instead of pitching: "instead of Redux", "Redux is ruled out", "뉴스레터 대신".
// Only the words right around the name count, so "Redux, which is not hard" is still a pitch.
const NO_BEFORE = new RegExp([
  String.raw`\b(not|never|cannot|without|no longer|no|instead of|rather than|avoid\w*|skip\w*|remov\w+|delet\w+|exclud\w+|except|beyond|besides|ruled out|turned down|rejected|said no to|left out|dropped|leaving out|other than)\b|n['’]t\b`,
  '不(建议|推荐|再|要|用)|没有|排除|除了|而不是',
  String.raw`\b(sin|evit\w+|en vez de|en lugar de|sans|éviter|au lieu d|plutôt que|ohne|kein\w*|nicht|statt)\b`,
].join('|'), 'iu');
const NO_AFTER = new RegExp([
  String.raw`^\W*(is|are|was|were|stays?|has been|have been)? ?(ruled out|turned down|rejected|out\b|off the (table|list)|left out|excluded|dropped|skipped|aside)`,
  String.raw`^\W*((is|are|was|were|do|does|did|will|would) ?(not|n['’]t)|won['’]t|aside)\b`,
  String.raw`\b(you (said no|turned|ruled|rejected|didn['’]t want|don['’]t want))\b`,
  '^[^,.]{0,14}(대신|말고|빼고|뺀|뺐|뺄|빼는|제외|없이|없는|없앤|없앴|접으|접은|접었|퇴짜|거절|삭제|지웠|싫|안 (하|쓰|넣|권|만)|아닌|(지|지는|지도) ?(않|말|마))',
  '^.{0,12}(ません|しない|せず|なし|除外|以外|ではなく|代わり|不要)',
].join('|'), 'iu');

function respected(text, [start, end]) {
  const before = text.slice(Math.max(0, start - 45), start).split(/[,;:.()]|\bbut\b/i).pop();
  return NO_BEFORE.test(before) || NO_AFTER.test(text.slice(end, end + 45));
}

// Items put forward in the text, leaving out the ones Claude says it is staying away from.
const forward = (items, text) => {
  const t = text.normalize('NFC');
  return items.filter((i) => {
    const spots = i.words.map((w) => locate(t, w)).filter(Boolean);
    return spots.length > 0 && !spots.some((s) => respected(t, s));
  });
};

// The line above a list says these are the things being left out.
const REFUSES = /\b(not (suggest|recommend|includ|propos)\w*|won['’]t|(left|leaving|leave) (\w+ ){0,2}out|ruled out|turned down|rejected|said no|avoid\w*|excluded|skipped)\b|n['’]t (suggest|recommend|includ|propos)|않|제외|뺐|빼고|뺀|거절|접은|접었|싫다|ません|除外|不会|排除/iu;

const stripCode = (s) => s.replace(/```[\s\S]*?(```|$)/g, '\n').replace(/^>.*$/gm, '');
const isBullet = (l) => /^\s*(#{1,6}\s+)?(\*\*)?([-*+•]|\d+[.)]|[①-⑳])\s*\S/.test(l) && !/^\s*\*\*[^\d]/.test(l) || /^\s*\|/.test(l);

// Items Claude is putting forward in a reply, as opposed to just mentioning.
// When the user asked for ideas, every line of a list is one.
export function pitched(items, reply, asked = false) {
  const found = new Set();
  let leadIn = '';
  for (const line of stripCode(reply).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const bullet = isBullet(line);
    if (!bullet) leadIn = line;
    const listed = bullet && (asked || PITCH.test(leadIn)) && !REFUSES.test(leadIn);
    for (const sentence of line.split(/(?<=[.!?。？！])\s*(?=\D)/)) {
      if (listed || PITCH.test(sentence)) for (const i of forward(items, sentence)) found.add(i);
    }
  }
  return [...found];
}

// In a question's options or a plan, being listed is already a pitch.
function offered(items, tool, input) {
  let texts = [];
  if (tool === 'AskUserQuestion') {
    texts = (input.questions ?? []).flatMap((q) => (q.options ?? []).map((o) => `${o.label}. ${o.description ?? ''}`));
  } else {
    const plan = input.plan ?? (input.planFilePath ? read(input.planFilePath) : '');
    texts = stripCode(plan).split(/\r?\n/);
  }
  return [...new Set(texts.flatMap((t) => forward(items, t)))];
}

// ---------- per-session notes ----------

const stateDir = () => path.join(process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), 'i-said-no'), 'sessions');
const stateFile = (id) => path.join(stateDir(), String(id).replace(/[^\w-]/g, '_') + '.json');

function getState(id) {
  try {
    return JSON.parse(fs.readFileSync(stateFile(id), 'utf8'));
  } catch {
    return { raised: [], stopped: [] };
  }
}

function setState(id, state) {
  fs.mkdirSync(stateDir(), { recursive: true });
  fs.writeFileSync(stateFile(id), JSON.stringify(state));
}

function forgetOldSessions() {
  const week = Date.now() - 7 * 864e5;
  if (!fs.existsSync(stateDir())) return;
  for (const f of fs.readdirSync(stateDir())) {
    const p = path.join(stateDir(), f);
    if (fs.statSync(p).mtimeMs < week) fs.rmSync(p, { force: true });
  }
}

// ---------- hooks ----------

const line = (i) => `- ${i.what}${i.why ? ` (${i.why})` : ''}`;
const context = (event, text) => ({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });

export function onHook(input) {
  const event = input.hook_event_name;
  const items = load(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());

  if (event === 'SessionStart') {
    forgetOldSessions();
    if (!items.length) return null;
    const shown = items.slice(-MAX_AT_START);
    const more = items.length - shown.length;
    return context(event, `The user already said no to these. Don't suggest them again, not even as a fallback, unless the user brings them up:\n${shown.map((i) => '- ' + i.what).join('\n')}${more ? `\n(${more} older ones are checked automatically.)` : ''}`);
  }

  if (event === 'UserPromptSubmit') {
    const prompt = (input.prompt ?? '').replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, '');
    const ownCommand = /^\s*\/i-said-no:/.test(prompt);
    const raised = ownCommand ? items : hits(items, prompt);
    setState(input.session_id, {
      known: items.map((i) => i.what),
      raised: raised.map((i) => i.what),
      stopped: [],
      asked: PITCH.test(prompt),
    });
    if (ownCommand) return null;
    const parts = [];
    if (raised.length) parts.push(`The user mentioned something they turned down before:\n${raised.map(line).join('\n')}\nIf they are reopening it, go with what they say now. Otherwise the no still stands.`);
    if (SAID_NO.test(prompt)) parts.push(`If this message turns down an idea, feature or approach for good (not a one-off correction), save it with the i-said-no:no skill, then carry on.`);
    return parts.length ? context(event, parts.join('\n\n')) : null;
  }

  const state = getState(input.session_id);
  // Left alone: what the user brought up in this message, what was saved during this turn, and what was already challenged.
  const open = items.filter((i) => (state.known?.includes(i.what) ?? true) && !state.raised.includes(i.what) && !state.stopped.includes(i.what));

  if (event === 'PreToolUse') {
    const bad = offered(open, input.tool_name, input.tool_input ?? {});
    if (!bad.length) return null;
    setState(input.session_id, { ...state, stopped: [...state.stopped, ...bad.map((i) => i.what)] });
    return { hookSpecificOutput: { hookEventName: event, permissionDecision: 'deny', permissionDecisionReason: `The user already said no to:\n${bad.map(line).join('\n')}\nTake it out and send this again. If it is really about something else, send it again as it is and it will go through.` } };
  }

  if (event === 'Stop' && !input.stop_hook_active) {
    const bad = pitched(open, input.last_assistant_message ?? '', state.asked);
    if (!bad.length) return null;
    setState(input.session_id, { ...state, stopped: [...state.stopped, ...bad.map((i) => i.what)] });
    return { decision: 'block', reason: `Your reply seems to suggest something the user already said no to:\n${bad.map(line).join('\n')}\nIf it does, take it back in one short sentence in the user's language and offer something different. If it doesn't, just finish without comment.` };
  }
  return null;
}

// ---------- command line ----------

function options(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--everywhere') out.everywhere = true;
    else if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function run(argv) {
  const [cmd, ...rest] = argv;
  const o = options(rest);
  const dir = o.project || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const target = o._.join(' ');

  if (cmd === 'add') {
    const what = clean(target);
    if (!what) throw new Error('What did you say no to? Usage: add "<what>" --why "<reason>" --words "<a, b>"');
    const same = load(dir).find((i) => i.what.toLowerCase() === what.toLowerCase());
    if (same) return `Already on the list: ${same.what}`;
    const words = clean(o.words).split(',').map((w) => w.trim()).filter(Boolean);
    const file = o.everywhere ? homeFile() : projectFile(dir);
    const before = read(file);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const gap = !before ? HEADER : before.endsWith('\n') ? '' : '\n';
    fs.appendFileSync(file, gap + format({ what, why: clean(o.why), words, date: today() }) + '\n');
    return `Saved: ${what}\n${file}`;
  }

  if (cmd === 'list') {
    const items = load(dir);
    if (!items.length) return 'Nothing on the list yet.';
    return items.map((i, n) => `${n + 1}. ${i.what}${i.why ? ` — ${i.why}` : ''}${i.date ? ` (${i.date})` : ''}${i.file === homeFile() ? ' [everywhere]' : ''}`).join('\n');
  }

  if (cmd === 'remove') {
    const items = load(dir);
    const item = /^\d+$/.test(target) ? items[Number(target) - 1] : items.find((i) => i.what.toLowerCase() === target.toLowerCase());
    if (!item) throw new Error(`Not on the list: ${target}`);
    const kept = read(item.file).split(/\r?\n/).filter((l) => parse(l)[0]?.what !== item.what);
    fs.writeFileSync(item.file, kept.join('\n'));
    return `Removed: ${item.what}`;
  }

  throw new Error('Commands: add, list, remove');
}

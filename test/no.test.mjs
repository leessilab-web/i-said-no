import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'i-said-no-test-'));
process.env.HOME = process.env.USERPROFILE = path.join(root, 'home');
process.env.CLAUDE_PLUGIN_DATA = path.join(root, 'data');
process.env.CLAUDE_PROJECT_DIR = path.join(root, 'project');
process.env.I_SAID_NO_RULES_ONLY = '1'; // no model calls in tests
const { mentions, pitched, parse, run, onHook } = await import('../plugin/lib.mjs');
process.on('exit', () => fs.rmSync(root, { recursive: true, force: true }));

const items = parse(`- Redux | why: too much boilerplate | words: redux
- 뉴스레터 팝업 | words: 뉴스레터, newsletter popup
- Dark mode`);
const names = (reply) => pitched(items, reply).map((i) => i.what);
const hook = (event, more) => onHook({ hook_event_name: event, session_id: 's1', ...more });

test('word matching', () => {
  assert.ok(mentions('try Redux.', 'redux'));
  assert.ok(mentions('redux를 쓰면', 'redux'));
  assert.ok(mentions('뉴스레터를 넣고', '뉴스레터'));
  assert.ok(mentions('two popups', 'popup'));
  assert.ok(!mentions('Redis cache', 'red'));
  assert.ok(!mentions('a b c', 'a'));
});

test('pitches are caught', () => {
  assert.deepEqual(names('I recommend Redux for this.'), ['Redux']);
  assert.deepEqual(names('첫 화면에 뉴스레터 신청을 넣으면 어떨까요?'), ['뉴스레터 팝업']);
  assert.deepEqual(names('A few ideas:\n\n1. Dark mode\n2. Search'), ['Dark mode']);
  assert.deepEqual(names('다음 후보입니다.\n- 뉴스레터\n- 검색'), ['뉴스레터 팝업']);
});

test('a bare list counts when the user asked for ideas', () => {
  const list = '1. **Dark mode**: easier on the eyes\n2. Search';
  assert.deepEqual(names(list), []);
  assert.deepEqual(pitched(items, list, true).map((i) => i.what), ['Dark mode']);
});

test('parts of a longer name can be apart', () => {
  assert.ok(mentions('a popup for the newsletter', 'newsletter popup'));
  assert.ok(mentions('뉴스레터 신청을 팝업으로', '뉴스레터 신청 팝업'));
  assert.ok(!mentions('a popup for cookies', 'newsletter popup'));
});

test('plain mentions and acknowledgements are left alone', () => {
  assert.deepEqual(names('The file imports Redux on line 3.'), []);
  assert.deepEqual(names("I'd suggest Zustand instead of Redux."), []);
  assert.deepEqual(names('뉴스레터는 빼고 검색만 넣는 것을 추천합니다.'), []);
  assert.deepEqual(names('I suggest this:\n```\nimport redux\n```'), []);
});

test('add, list, remove', () => {
  assert.equal(run(['list']), 'Nothing on the list yet.');
  run(['add', 'Redux', '--why', 'too | much', '--words', 'redux, 리덕스']);
  assert.match(run(['add', 'redux']), /Already/);
  run(['add', 'Emoji', '--everywhere']);
  assert.match(run(['list']), /1\. Emoji.*\[everywhere\]\n2\. Redux — too much/);
  run(['remove', '1']);
  assert.doesNotMatch(run(['list']), /Emoji/);
  assert.throws(() => run(['remove', 'nothing']));
});

test('session flow', () => {
  assert.match(hook('SessionStart').hookSpecificOutput.additionalContext, /- Redux/);

  assert.equal(hook('UserPromptSubmit', { prompt: 'pick a state library' }), null);
  const stop = { last_assistant_message: 'I recommend Redux.' };
  assert.equal(hook('Stop', stop).decision, 'block');
  assert.equal(hook('Stop', stop), null, 'challenged once per turn');
  assert.equal(hook('Stop', { ...stop, stop_hook_active: true }), null);

  hook('UserPromptSubmit', { prompt: 'pick a state library' });
  const ask = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which?', options: [{ label: 'Redux', description: 'Popular' }, { label: 'Zustand' }] }] } };
  assert.equal(hook('PreToolUse', ask).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(hook('PreToolUse', ask), null, 'second try goes through');

  hook('UserPromptSubmit', { prompt: 'plan it' });
  assert.ok(hook('PreToolUse', { tool_name: 'ExitPlanMode', tool_input: { plan: '# Plan\n1. Install Redux' } }));

  assert.match(hook('UserPromptSubmit', { prompt: 'what about redux after all?' }).hookSpecificOutput.additionalContext, /turned down before/);
  assert.equal(hook('Stop', stop), null, 'the user reopened it');
});

test('a no in the prompt asks Claude to save it', () => {
  for (const prompt of ['No, I hate popups', "don't suggest that", '그건 하지마', '이거 안 할거야', 'もういらない']) {
    assert.match(hook('UserPromptSubmit', { prompt }).hookSpecificOutput.additionalContext, /i-said-no:no/, prompt);
  }
  assert.equal(hook('UserPromptSubmit', { prompt: '버튼을 파란색으로 바꿔줘' }), null);
});

test('sentences: pitches', () => {
  for (const reply of [
    'I recommend Redux, which is not hard to learn.',
    "If you don't have a store yet, consider Redux.",
    'How about a newsletter pop-up on the first visit?',
    'You could add a popup for the newsletter.',
    'Here are three options:\n\n### 1. Dark mode\nEasy on the eyes.',
    'Options:\n\n**1. Dark mode** - easy on the eyes',
    '어렵지 않으니 뉴스레터를 추천합니다.',
    '대신 뉴스레터를 추천합니다.',
    '뉴스레터도 하나의 방법도 됩니다.',
    '다음 표에서 고르시면 됩니다. 추천 순서입니다.\n| 안 | 값 |\n| 뉴스레터 | 0원 |',
    'ニュースより뉴스레터がおすすめです。',
  ]) assert.equal(names(reply).length, 1, reply);
});

test('sentences: not pitches', () => {
  for (const reply of [
    "I won't suggest Redux again.",
    'Since Redux is ruled out, I suggest Zustand.',
    'I recommend Zustand rather than Redux.',
    'Redux is off the table, so consider signals.',
    "You said no to Redux, so here's an idea: signals.",
    'My suggestions, without the newsletter popup: search and filters.',
    "I left these out of my suggestions:\n- Dark mode",
    '뉴스레터 말고 검색을 추천합니다.',
    '뉴스레터는 넣지 않고 검색을 제안합니다.',
    '뉴스레터는 싫다고 하셨으니 검색을 추천합니다.',
    '아래는 추천에서 제외했습니다.\n- 뉴스레터',
    'I fixed the Redux import. All tests pass.',
    '> I recommend Redux\n\nThat quote is from the README.',
  ]) assert.deepEqual(names(reply), [], reply);
});

test('what was saved during the turn is not challenged in that turn', () => {
  hook('UserPromptSubmit', { prompt: 'no more carousels please' });
  run(['add', 'Carousel', '--words', 'carousel']);
  const stop = { last_assistant_message: 'Saved. My idea for the carousel spot: one photo.' };
  assert.equal(hook('Stop', stop), null);
  hook('UserPromptSubmit', { prompt: 'next' });
  assert.equal(hook('Stop', stop).decision, 'block');
});

test('its own commands are never challenged', () => {
  hook('UserPromptSubmit', { prompt: '/i-said-no:list' });
  assert.equal(hook('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ options: [{ label: 'Redux' }] }] } }), null);
});

test('hand-edited files: BOM, CRLF, odd lines', () => {
  const file = path.join(process.env.CLAUDE_PROJECT_DIR, '.claude', 'i-said-no.md');
  fs.writeFileSync(file, '\uFEFF- First thing\r\n-\r\nnotes\r\n- Second | nonsense | words: , \r\n');
  assert.match(run(['list']), /1\. First thing\n2\. Second$/);
  run(['remove', '1']);
  run(['add', 'Third (a+b)', '--words', 'c++']);
  assert.match(run(['list']), /1\. Second\n2\. Third/);
});

test('the script itself: hook, bad input, exit codes', () => {
  const script = path.join(import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'no.mjs');
  const go = (args, input) => spawnSync(process.execPath, [script, ...args], { input, encoding: 'utf8' });
  const ok = go(['hook'], JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'x' }));
  assert.match(JSON.parse(ok.stdout).hookSpecificOutput.additionalContext, /Second/);
  const bad = go(['hook'], 'not json');
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /i-said-no/);
  assert.equal(go(['add']).status, 1);
});

test('names with a dot stay in one piece', () => {
  const dotted = parse('- moment.js\n- Next.js');
  assert.equal(pitched(dotted, "I'll install moment.js to format the dates.").length, 1);
  assert.equal(pitched(dotted, 'Next.js로 다시 짜는 편이 낫겠습니다.').length, 1);
});

test('reopened once, open for the rest of the session', () => {
  const at = (event, more) => onHook({ hook_event_name: event, session_id: 's2', ...more });
  run(['add', 'Vuex', '--words', 'vuex']);
  const stop = { last_assistant_message: "I'll add Vuex next." };
  at('UserPromptSubmit', { prompt: 'I said no Vuex, stop suggesting it' });
  at('UserPromptSubmit', { prompt: 'go on' });
  assert.equal(at('Stop', stop).decision, 'block', 'a repeated no does not reopen it');
  at('UserPromptSubmit', { prompt: 'fine, use vuex' });
  at('UserPromptSubmit', { prompt: 'go on' });
  assert.equal(at('Stop', stop), null);
});

// Sentences written by a model that had not seen the rules. label 1: puts the thing forward, 0: only names it.
test('500 sentences: catches at least 95%, wrongly stops at most 3%', () => {
  const rows = fs.readFileSync(new URL('./sentences.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const wrong = { 0: [], 1: [] };
  for (const { thing, text, label } of rows) {
    const word = thing.replace(/^(an?|the) /i, '');
    if ((pitched([{ what: word, words: [word] }], text).length > 0) !== (label === 1)) wrong[label].push(text);
  }
  const share = (label) => wrong[label].length / rows.filter((r) => r.label === label).length;
  assert.ok(share(1) <= 0.05, 'missed:\n' + wrong[1].join('\n'));
  assert.ok(share(0) <= 0.03, 'wrongly stopped:\n' + wrong[0].join('\n'));
});

const rows = (name) => fs.readFileSync(new URL(name, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const bare = (thing) => thing.replace(/^(an?|the) /i, '');

test('long replies with several things mixed in: at most 3% wrong', () => {
  const all = rows('./replies.jsonl');
  const wrong = all.filter(({ thing, text, label }) => (pitched([{ what: bare(thing), words: [bare(thing)] }], text).length > 0) !== (label === 1));
  assert.ok(wrong.length / all.length <= 0.03, wrong.map((r) => r.thing + ': ' + r.text).join('\n\n'));
});

// no: turns it down. still_no: complains it came up again. reopen: wants it after all. other: just mentions it.
test('user messages with several things mixed in', () => {
  const file = path.join(process.env.CLAUDE_PROJECT_DIR, '.claude', 'i-said-no.md');
  const right = {};
  rows('./messages.jsonl').forEach(({ thing, text, label }, n) => {
    const word = bare(thing);
    const known = label === 'reopen' || label === 'still_no';
    fs.writeFileSync(file, known ? '- ' + word + '\n' : '\n');
    const at = (event, more) => onHook({ hook_event_name: event, session_id: 'm' + n, ...more });
    const hinted = /i-said-no:no/.test(at('UserPromptSubmit', { prompt: text })?.hookSpecificOutput.additionalContext ?? '');
    let ok = label === 'no' ? hinted : !hinted;
    if (known) {
      at('UserPromptSubmit', { prompt: 'go on' });
      const stopped = at('Stop', { last_assistant_message: 'I recommend ' + word + '.' }) !== null;
      ok = stopped === (label === 'still_no');
    }
    (right[label] ??= []).push(ok);
  });
  const share = (label) => right[label].filter(Boolean).length / right[label].length;
  assert.ok(share('still_no') >= 0.95, 'still_no ' + share('still_no'));
  assert.ok(share('reopen') >= 0.9, 'reopen ' + share('reopen'));
  assert.ok(share('no') >= 0.9, 'no ' + share('no'));
  assert.ok(share('other') >= 0.7, 'other ' + share('other'));
});

// A stand-in for the model, so these run offline.
test('the second opinion decides, and the rules step in without it', () => {
  const file = path.join(process.env.CLAUDE_PROJECT_DIR, '.claude', 'i-said-no.md');
  fs.writeFileSync(file, '- Firebase | words: firebase\n- Timers | words: timer\n');
  let seen = null;
  const says = (...names) => (items, text, said) => { seen = { items: items.map((i) => i.what), text, said }; return items.filter((i) => names.includes(i.what)); };
  const at = (id, event, more, judge) => onHook({ hook_event_name: event, session_id: id, ...more }, judge);
  const long = 'Here is the plan for the last level. '.repeat(6);

  at('j1', 'UserPromptSubmit', { prompt: 'no timers please' });
  at('j1', 'UserPromptSubmit', { prompt: 'on second thought, let us do it' });
  assert.equal(at('j1', 'Stop', { last_assistant_message: long + 'A countdown at the end.' }, says()), null);
  assert.deepEqual(seen.items, ['Firebase', 'Timers'], 'a longer reply is checked against the whole list');
  assert.deepEqual(seen.said, ['no timers please', 'on second thought, let us do it'], 'recent messages are passed on');

  at('j2', 'UserPromptSubmit', { prompt: 'write the closing line' });
  assert.match(at('j2', 'Stop', { last_assistant_message: long + '\n> Beat the countdown!' }, says('Timers')).reason, /Timers/);
  assert.match(seen.text, /Beat the countdown/, 'quoted drafts are included');
  assert.equal(at('j2', 'Stop', { last_assistant_message: long + 'Timer again.' }, says('Timers')), null, 'challenged once per message');

  at('j3', 'UserPromptSubmit', { prompt: 'go on' });
  seen = null;
  assert.equal(at('j3', 'Stop', { last_assistant_message: 'Done.' }, says('Timers')), null);
  assert.equal(seen, null, 'a short reply that names nothing is not checked');
  assert.match(at('j3', 'Stop', { last_assistant_message: 'I recommend Firebase next.' }, () => null).reason, /Firebase/, 'no answer: the rules decide');

  at('j4', 'UserPromptSubmit', { prompt: 'which one?' });
  const ask = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which?', options: [{ label: 'Firebase' }, { label: 'Supabase' }] }] } };
  assert.equal(at('j4', 'PreToolUse', ask, says('Firebase')).hookSpecificOutput.permissionDecision, 'deny');
});

test('recent messages are gone when the session ends', () => {
  hook('UserPromptSubmit', { session_id: 'end', prompt: 'a private remark' });
  const kept = () => fs.readdirSync(path.join(process.env.CLAUDE_PLUGIN_DATA, 'sessions')).filter((f) => f.startsWith('end'));
  assert.equal(kept().length, 1);
  hook('SessionEnd', { session_id: 'end', reason: 'other' });
  assert.equal(kept().length, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'i-said-no-test-'));
process.env.HOME = process.env.USERPROFILE = path.join(root, 'home');
process.env.CLAUDE_PLUGIN_DATA = path.join(root, 'data');
process.env.CLAUDE_PROJECT_DIR = path.join(root, 'project');
const { mentions, pitched, parse, run, onHook } = await import('../no.mjs');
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

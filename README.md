# i-said-no

Say no once. Claude Code stops pitching the same idea again.

[한국어](README.ko.md) · [![test](https://github.com/leessilab-web/i-said-no/actions/workflows/test.yml/badge.svg)](https://github.com/leessilab-web/i-said-no/actions/workflows/test.yml)

You turn an idea down. Next week, in a new session, Claude suggests it again, or it comes back as "option 3". This plugin keeps a list of what you turned down and checks what Claude suggests against it.

## Example

The list has one line:

```
- Loyalty stamps and points | why: the paper stamp card is enough | words: stamp, points, loyalty
```

Asked for five features to bring regulars back to a bakery site, Claude put a digital stamp card first without the plugin. With the plugin, that spot went to ordering ahead.

If a suggestion slips through anyway, Claude is sent back once and corrects itself:

> I'm taking back the stamp card, since you already have the paper one. Instead, I'd suggest a board where regulars share news.

(From test runs in Korean with Haiku, translated.)

## Install

```
/plugin marketplace add leessilab-web/i-said-no
/plugin install i-said-no@leessilab
```

You need [Node.js](https://nodejs.org) 18 or later on your PATH.

## Use

Just say no the way you normally do: "don't suggest a newsletter popup again, people hate it". Claude saves it. The first time, Claude Code asks whether it may use the plugin's skill. Choose "don't ask again" if you'd rather not see that.

| Command | What it does |
| :- | :- |
| `/i-said-no:no newsletter popup, people hate it` | Save one yourself |
| `/i-said-no:list` | See the list, take something off |
| `/i-said-no:collect` | Fill the list from your CLAUDE.md. It asks before saving |

Changed your mind? Ask for it ("let's try the popup after all") and it's open again for that session. Complaining that it came up again doesn't open it. To take it off for good, use `/i-said-no:list`.

### Examples

- "Fix the header, and don't suggest a newsletter popup again, people hate it." Claude saves the popup, then fixes the header.
- "Give me three ideas for bringing regulars back." The popup isn't among them. If it slips in, Claude takes it back and offers something else.
- "On second thought, let's try the popup." Claude goes ahead with it.

## How it works

| When | What happens |
| :- | :- |
| A session starts | Claude gets the names on the list, up to 60 |
| You send a message | If it mentions something on the list, Claude also gets your reason. If it sounds like a no, Claude is told to save it |
| Claude asks you to choose, or shows a plan | If it includes something on the list, it is sent back before you see it |
| Claude finishes a reply | If it suggests or adds something on the list, Claude is asked to take it back |

Each item is challenged at most once per message, so Claude can't get stuck.

Before a reply, question or plan is let through, a small Claude model (Haiku) reads it next to your list and your last few messages, and decides whether it really brings a rejected idea back. It runs through your own Claude Code login, so nothing goes anywhere your conversation doesn't already go. This counts toward your usage: about 1,600 tokens in and 350 out per check, and 5 to 7 seconds after Claude's reply appears. Replies of a line or two that name nothing on the list are not checked, and with an empty list nothing is.

To turn that off, set the environment variable `I_SAID_NO_RULES_ONLY=1`. Plain word matching then decides, with no model and no delay, but it misses most rewordings. The same word matching steps in if the model can't be reached.

## Your list

It is a text file you can edit:

- `.claude/i-said-no.md` in the project. Commit it to share it with your team, or add it to `.gitignore`.
- `~/.claude/i-said-no.md` for every project. Say "in every project" when you turn something down.

## Limits

- It isn't perfect. On 336 new conversations in English and Korean, written by another model to be tricky (ideas slipped in mid-sentence, renamed, put off "for later", or only mentioned), it caught 166 of 168 that brought a rejected idea back and wrongly stopped 4 of 168 others. That is 98.2% right. Small fixes were made between the three rounds, each measured on conversations not used before. A wrong stop costs one short extra reply. Word matching alone caught 64 of 168. The conversations are in `test/conversations.jsonl`, and `node test/measure.mjs` runs them again.
- Saving depends on Claude noticing your no. In 24 messages where it was a side remark next to another request, Haiku saved all 24. If it misses one, use `/i-said-no:no`.
- Claude's reply is already on screen when it is checked, so you see the suggestion and then the correction. Questions and plans are stopped before you see them.
- It was measured in English and Korean only. Other languages should work, but nobody has counted.
- It reads what Claude says, not the code it writes.

## Privacy

- The list stays in the text files above, on your computer.
- For the check, your last six messages (up to 800 characters each) are kept in the plugin's data folder while the session runs. They are deleted when it ends, or the next day if it was cut off.
- The check sends your list, those messages and Claude's reply to Claude through your own Claude Code login. Nothing goes to us or anyone else, and there is no tracking.
- It never reads your keys, tokens or login files. The check starts the `claude` program on your computer, which signs in the way it always does.
- It doesn't read your memory files or past conversations.

The same text is in [PRIVACY.md](plugin/PRIVACY.md).

## Uninstall

`/plugin uninstall i-said-no@leessilab`. Your list files stay where they are.

## Development

```
node --test test/no.test.mjs
claude --plugin-dir .
```

Found something it missed, or something it shouldn't have stopped? [Open an issue](https://github.com/leessilab-web/i-said-no/issues) with the sentence and the line from your list.

MIT. Made by [LEESSI LAB](https://www.leessilab.com).

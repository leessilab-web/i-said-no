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
| `/i-said-no:collect` | Fill the list from your CLAUDE.md and memory. It asks before saving |

Changed your mind? Ask for it ("let's try the popup after all") and it's open again for that session. Complaining that it came up again doesn't open it. To take it off for good, use `/i-said-no:list`.

## How it works

| When | What happens |
| :- | :- |
| A session starts | Claude gets the names on the list, up to 60 |
| You send a message | If it mentions something on the list, Claude also gets your reason. If it sounds like a no, Claude is told to save it |
| Claude asks you to choose, or shows a plan | If it includes something on the list, it is sent back before you see it |
| Claude finishes a reply | If it suggests or adds something on the list, Claude is asked to take it back |

Each item is challenged at most once per message, so Claude can't get stuck.

The checks are plain word matching. They use no model and no network. Only the text handed to Claude uses tokens: the names at the start, and a few lines when something matches.

## Your list

It is a text file you can edit:

- `.claude/i-said-no.md` in the project. Commit it to share it with your team, or add it to `.gitignore`.
- `~/.claude/i-said-no.md` for every project. Say "in every project" when you turn something down.

## Limits

- It doesn't catch everything. On 196 new sentences in English and Korean, written by a model that hadn't seen the rules, version 1.1.0 caught 93 of 98 suggestions and wrongly stopped 2 of 98 others. A wrong stop costs one short extra reply.
- Your own messages are read the same way. On 79 new messages with several things mixed in, before the last small fixes in 1.2.0, it noticed 19 of 24 rejections, kept the no after 15 of 16 complaints, and reopened 18 of 20 ideas people asked for again. If it misses a rejection, use `/i-said-no:no`.
- It finds words, not meanings. If Claude describes the idea in words that aren't on the line, it gets through. Add the word to the line.
- Claude's reply is already on screen when it is checked, so you see the suggestion and then the correction. Questions and plans are stopped before you see them.
- It recognizes suggestions best in English and Korean. Japanese, Chinese, Spanish, French and German have basic support.
- It reads what Claude says, not the code it writes.

## Uninstall

`/plugin uninstall i-said-no@leessilab`. Your list files stay where they are.

## Development

```
node --test test/no.test.mjs
claude --plugin-dir .
```

Found something it missed, or something it shouldn't have stopped? [Open an issue](https://github.com/leessilab-web/i-said-no/issues) with the sentence and the line from your list.

MIT. Made by [LEESSI LAB](https://www.leessilab.com).

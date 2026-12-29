# Privacy

i-said-no is made by LEESSI LAB (https://www.leessilab.com). We receive no data from it.

- **What it stores:** the list of things you turned down, in `.claude/i-said-no.md` in your project or `~/.claude/i-said-no.md`. It stays until you delete it.
- **What it keeps for a short time:** your last six messages, up to 800 characters each, and the names of list items that came up. They sit in the plugin's data folder on your computer while the session runs, and are deleted when it ends, or the next day if it was cut off.
- **What it sends:** your list, those messages and Claude's reply go to Claude, through your own Claude Code login, to check whether a rejected idea came back. Set `I_SAID_NO_RULES_ONLY=1` to turn this off.
- **What it doesn't do:** it never reads your keys, tokens or login files. For the check it starts the `claude` program on your computer, and that program signs in the way it always does. It sends nothing to us or to anyone else, has no tracking, and doesn't read your memory files or past conversations.

Questions: https://github.com/leessilab-web/i-said-no/issues

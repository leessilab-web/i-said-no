---
name: "no"
description: Save something the user turned down so it is never suggested again. Use when the user rejects an idea, feature, tool or approach for good, or takes back an earlier no.
argument-hint: "[what you don't want] [why]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *)
---

What the user turned down: $ARGUMENTS

If that is empty, take it from what they just said.

Save it:

```
node "${CLAUDE_PLUGIN_ROOT}/no.mjs" add "<what>" --why "<reason>" --words "<word, word>" --project "${CLAUDE_PROJECT_DIR}"
```

- `what`: a short name for the thing, in the user's language.
- `why`: their reason, in their words. Leave `--why` out if they gave none. Never make one up.
- `words`: 2 to 6 ways it would be named in a suggestion, in the user's language and English. Specific names only: "newsletter popup", not "popup" if other popups are fine.
- Add `--everywhere` only if they mean every project.
- No `"`, `$`, `` ` `` or `|` inside the values.
- One thing per entry.

If they changed their mind, run `node "${CLAUDE_PLUGIN_ROOT}/no.mjs" remove "<what>" --project "${CLAUDE_PROJECT_DIR}"` with the exact name from `list`.

Then tell them in one short line what was saved, and go on with whatever else they asked. From here on, leave the thing out without pointing out that you did.

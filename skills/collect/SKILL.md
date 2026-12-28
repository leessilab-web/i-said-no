---
name: collect
description: Fill the list from what the user already wrote in CLAUDE.md and memory.
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *)
---

Find things the user already turned down for good, using the CLAUDE.md and memory index in your context. Open a memory file only when its one-line entry doesn't say what was rejected.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/no.mjs" list --project "${CLAUDE_PROJECT_DIR}"` so you don't repeat what is there.
2. Pick only clear rejections of an idea, feature, tool or approach. Leave out style rules, one-off corrections and anything a later note reversed.
3. Show them as a numbered list, one line each, and ask which to leave out. Save nothing before they answer.
4. Save each one with `node "${CLAUDE_PLUGIN_ROOT}/no.mjs" add "<what>" --why "<reason>" --words "<word, word>" --project "${CLAUDE_PROJECT_DIR}"`. For `words`, give 2 to 6 specific ways it would be named in a suggestion, in the user's language and English. No `"`, `$`, `` ` `` or `|` inside the values.

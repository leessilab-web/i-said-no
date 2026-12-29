---
name: list
description: Show everything the user said no to.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/no.mjs" *)
---

Run `node "${CLAUDE_PLUGIN_ROOT}/no.mjs" list --project "${CLAUDE_PROJECT_DIR}"` and show the result as it is, in the user's language. Say that any of them can be taken off by telling you its number. If they give a number, run the same command with `remove <number>` in place of `list`.

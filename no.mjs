#!/usr/bin/env node
import fs from 'node:fs';
import { onHook, run } from './lib.mjs';

if (process.argv[2] === 'hook') {
  // A broken list must never get in the way of the session: report to stderr and let everything through.
  try {
    const out = onHook(JSON.parse(fs.readFileSync(0, 'utf8')));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch (e) {
    process.stderr.write(`i-said-no: ${e.message}\n`);
  }
} else {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

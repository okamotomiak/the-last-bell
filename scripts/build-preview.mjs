// Next clears its export directory. Build away from the live server so a tab
// opened before this update can still start its first siege or trap test.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
execFileSync(process.execPath, [next, 'build'], {
  env: { ...process.env, BELL_PREVIEW: '1' },
  stdio: 'inherit',
});

// Move complete files in place, keeping previous content-hashed chunks.
function publish(from, to) {
  mkdirSync(to, { recursive: true });
  const entries = readdirSync(from, { withFileTypes: true });
  for (const entry of entries) {
    const src = join(from, entry.name), dest = join(to, entry.name);
    if (entry.isDirectory()) publish(src, dest);
    else if (entry.name !== 'index.html') renameSync(src, dest);
  }
  if (entries.some(entry => entry.name === 'index.html')) renameSync(join(from, 'index.html'), join(to, 'index.html'));
}
publish('build/preview', 'out');

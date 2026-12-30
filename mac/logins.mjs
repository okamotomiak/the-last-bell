// The GitHub logins this Mac already has, then the one typed into the app.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';

const run = (cmd, args, input) => new Promise(ok => { const p = execFile(cmd, args, { timeout: 8000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: '/usr/bin/true' } }, (e, out) => ok(e ? '' : out)); p.on('error', () => ok('')); p.stdin?.on('error', () => {}); p.stdin?.end(input); });
export async function* logins(typed) {
  const own = typed(); if (own) yield own;
  for (const gh of ['/opt/homebrew/bin/gh', '/usr/local/bin/gh']) if (existsSync(gh)) { const t = (await run(gh, ['auth', 'token', '--hostname', 'github.com'])).trim(); if (t) yield t; }
  if (await run('/usr/bin/xcode-select', ['-p'])) { // without the developer tools, asking for git opens an installer
    const t = /^password=(.+)$/m.exec(await run('/usr/bin/git', ['credential', 'fill'], 'protocol=https\nhost=github.com\n\n'))?.[1]; if (t) yield t;
  }
}

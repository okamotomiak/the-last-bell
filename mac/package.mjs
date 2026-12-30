// Makes the Mac app, one for Apple's own chips and one for Intel. Run on a Mac: the app is signed there, with no name, so macOS asks once before it opens it.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packager } from '@electron/packager';

const dir = import.meta.dirname, { version, devDependencies } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')), run = (c, ...a) => execFileSync(c, a, { stdio: 'inherit' });
for (const out of await packager({
  dir, out: join(dir, 'dist'), overwrite: true, platform: 'darwin', arch: ['arm64', 'x64'], name: 'The Last Bell', appBundleId: 'org.thelastbell.game', appVersion: version, electronVersion: devDependencies.electron, icon: join(dir, 'icon.icns'),
  asar: true, prune: true, ignore: [/^\/dist/, /^\/node_modules/, /^\/(package|saves|publish)\.mjs$/, /^\/package-lock/, /\.py$/], appCategoryType: 'public.app-category.games', darwinDarkModeSupport: true,
})) {
  const at = join(out, 'The Last Bell.app'), arch = out.endsWith('arm64') ? 'apple' : 'intel'; if (!existsSync(at)) throw new Error('no app in ' + out);
  if (process.platform !== 'darwin') { console.log('Not signed: this is not a Mac.', at); continue; }
  run('codesign', '--force', '--deep', '--sign', '-', at); run('codesign', '--verify', '--deep', '--strict', at);
  run('ditto', '-c', '-k', '--keepParent', at, join(dir, 'dist', `The-Last-Bell-${version}-${arch}.zip`));
}

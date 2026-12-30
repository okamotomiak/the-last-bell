// The save folder is the one `npm run dev` uses, so this takes its code from there: saves.gen.mjs is src/app/saves/route.dev.ts without the types.
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const here = new URL('.', import.meta.url);
writeFileSync(new URL('saves.gen.mjs', here), stripTypeScriptTypes(readFileSync(new URL('../src/app/saves/route.dev.ts', here), 'utf8')));

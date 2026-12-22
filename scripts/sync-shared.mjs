// Copies the rules both projects follow from the server project. Change them there, then run `pnpm shared:sync` here.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const from = resolve(process.env.SERVER_DIR ?? '../esign-server', 'src/shared');
if (!existsSync(`${from}/index.ts`)) { console.error(`${from} was not found. Set SERVER_DIR to the server project.`); process.exit(1); }
rmSync('src/shared', { recursive: true, force: true });
cpSync(from, 'src/shared', { recursive: true });
console.log(`Copied ${from}`);

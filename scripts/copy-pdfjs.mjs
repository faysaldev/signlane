// PDF.js loads its character maps, fonts and decoders at run time, so they are served from /pdfjs.
import { cpSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) if (existsSync(join(root, dir))) cpSync(join(root, dir), `public/pdfjs/${dir}`, { recursive: true });

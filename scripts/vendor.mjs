// Copies the 67js build files the page loads from node_modules into vendor/67js/,
// so the site runs as plain static files (GitHub Pages) without npm install.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules/67js');
const target = join(root, 'vendor/67js');
const entries = ['67.module.js', 'runtime.js'];

const seen = new Set();
const queue = [...entries];
while (queue.length) {
  const file = queue.pop();
  // The pattern also matches import examples inside comments; those files don't exist.
  if (seen.has(file) || !existsSync(join(source, 'build', file))) continue;
  seen.add(file);
  const code = readFileSync(join(source, 'build', file), 'utf8');
  for (const match of code.matchAll(/(?:from|import)\s*\(?\s*["']\.\/([^"']+)["']/g)) queue.push(match[1]);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of seen) cpSync(join(source, 'build', file), join(target, file));
for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) cpSync(join(source, file), join(target, file));
const { version } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
console.log(`vendored 67js ${version}: ${seen.size} files`);

import { readFileSync } from 'node:fs';
import path from 'node:path';

// Reads a file from the project folder, for example readText('prompts', 'standard-rewrite.md').
// On Vercel, vercel.json "includeFiles" ships /prompts and /examples with each function.
export function readText(...parts) {
  return readFileSync(path.join(process.cwd(), ...parts), 'utf8');
}

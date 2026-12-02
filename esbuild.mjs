// Bundles the extension and the MCP server into out/ for the packaged extension.
//
//   node esbuild.mjs               development bundle with source maps
//   node esbuild.mjs --production  minified bundle (used by vscode:prepublish)
//
// Day-to-day development (F5, tests) uses `npm run compile` (tsc) instead; this
// bundle is what ships. Everything the server needs ends up in two files plus
// tiktoken's WASM binary, so the package carries no node_modules folder.

import { build } from 'esbuild';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const production = process.argv.includes('--production');
const require = createRequire(import.meta.url);

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  minify: production,
  sourcemap: !production,
  metafile: true,
  logLevel: 'warning'
};

await mkdir('out', { recursive: true });
const results = await Promise.all([
  build({ ...common, entryPoints: ['src/extension.ts'], outfile: 'out/extension.js', external: ['vscode'] }),
  build({ ...common, entryPoints: ['src/mcp-server.ts'], outfile: 'out/mcp-server.js' })
]);

// tiktoken/lite reads its WASM binary from next to the code that loads it,
// which after bundling is out/mcp-server.js.
const wasm = require.resolve('tiktoken/lite/tiktoken_bg.wasm');
await copyFile(wasm, 'out/tiktoken_bg.wasm');

// Bundling drops the license files that node_modules used to carry, so
// collect them for every package that ended up in the bundle (tiktoken's
// WASM binary is covered too, since its loader is bundled).
const packageDirs = new Set();
for (const { metafile } of results) {
  for (const input of Object.keys(metafile.inputs)) {
    const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input);
    if (match) {
      packageDirs.add(match[1]);
    }
  }
}
if (![...packageDirs].some((dir) => dir.endsWith('node_modules/tiktoken'))) {
  throw new Error('tiktoken is missing from the bundle inputs; check the notices logic.');
}
await writeFile('out/THIRD_PARTY_NOTICES.txt', await thirdPartyNotices([...packageDirs]));

console.log(
  `Bundled out/extension.js and out/mcp-server.js${production ? ' (production)' : ''} ` +
    `with ${packageDirs.size} third-party packages.`
);

async function thirdPartyNotices(dirs) {
  const sections = [];
  for (const dir of dirs) {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
    const licenseFile = (await readdir(dir)).find((name) => /^(licen[cs]e|copying)(\.|$)/i.test(name));
    const text = licenseFile
      ? (await readFile(join(dir, licenseFile), 'utf8')).trim()
      : `License: ${pkg.license ?? 'see package'}`;
    sections.push(`${pkg.name}@${pkg.version} (${pkg.license ?? 'unknown'})\n\n${text}`);
  }
  sections.sort();
  return (
    'This extension bundles the following third-party packages.\n\n' +
    sections.join(`\n\n${'-'.repeat(72)}\n\n`) +
    '\n'
  );
}

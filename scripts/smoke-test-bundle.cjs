'use strict';
/**
 * Smoke test for the bundled extension (run it through `npm run test:bundle`).
 *
 * Copies out/ and package.json into an empty folder, exactly what the VSIX
 * contains, and talks to out/mcp-server.js over real stdio. Because that folder
 * has no node_modules, this fails if the bundle still depends on one, or if
 * tiktoken cannot find its WASM binary.
 */

const assert = require('node:assert/strict');
const { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

const repo = join(__dirname, '..');

async function main() {
  const base = mkdtempSync(join(tmpdir(), 'ai-token-optimizer-smoke-'));
  try {
    const extension = join(base, 'extension');
    cpSync(join(repo, 'out'), join(extension, 'out'), { recursive: true });
    cpSync(join(repo, 'package.json'), join(extension, 'package.json'));

    const workspace = join(base, 'workspace');
    mkdirSync(workspace);
    writeFileSync(join(workspace, 'app.ts'), '// header\nconst key = "AKIAIOSFODNN7EXAMPLE";\n\n\n\nrun();\n');

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [join(extension, 'out', 'mcp-server.js')],
      cwd: base,
      env: {
        PATH: process.env.PATH ?? '',
        WORKSPACE_ROOT: workspace,
        STATS_FILE: join(base, 'stats.json')
      },
      stderr: 'pipe'
    });
    let serverLog = '';
    transport.stderr?.on('data', (chunk) => (serverLog += chunk));

    const client = new Client({ name: 'smoke-test', version: '0.0.0' });
    try {
      await client.connect(transport);
      const { version } = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
      assert.equal(client.getServerVersion()?.version, version, 'server reports the package version');

      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((tool) => tool.name).sort(), [
        'get_token_stats',
        'optimize_context',
        'read_file_optimized'
      ]);

      const read = await callTool(client, 'read_file_optimized', { path: 'app.ts' });
      assert.match(read, /^\[token-optimizer\] \d+->\d+ tokens \(saved \d+, [\d.]+%\) \| redacted 1: secrets 1\n/);
      assert.ok(read.endsWith('const key = "[REDACTED_SECRET]";\n\nrun();'), read);

      const log = await callTool(client, 'optimize_context', {
        text: 'retry\nretry\nretry\nretry\ndone',
        languageId: 'log'
      });
      assert.ok(log.endsWith('retry  (x4)\ndone'), log);

      const stats = await callTool(client, 'get_token_stats');
      assert.match(stats, /^Calls: 2$/m);
    } catch (err) {
      console.error(`Server stderr:\n${serverLog || '(empty)'}`);
      throw err;
    } finally {
      await client.close();
    }
    console.log('Bundle smoke test passed: the packaged MCP server runs without node_modules.');
  } catch (err) {
    console.error('Bundle smoke test FAILED.');
    throw err;
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

async function callTool(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content;
  assert.ok(!result.isError, `${name} returned an error: ${first?.text}`);
  return first.text;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

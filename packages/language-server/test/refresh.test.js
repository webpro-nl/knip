import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  NOTIFICATION_MODULE_GRAPH_BUILT,
  REQUEST_FILE_NODE,
  REQUEST_PACKAGE_JSON,
  REQUEST_RESTART,
  REQUEST_RESULTS,
} from '../src/constants.js';

const startServer = (cwd, t, config = {}) => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), '--stdio'], {
    cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  t.after(() => child.kill());
  let buffer = Buffer.alloc(0);
  let nextId = 1;
  const messages = [];
  const send = payload => {
    const body = JSON.stringify({ jsonrpc: '2.0', ...payload });
    child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  };
  child.stdout.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const header = buffer.indexOf('\r\n\r\n');
      if (header === -1) return;
      const length = Number(
        buffer
          .subarray(0, header)
          .toString()
          .match(/Content-Length: (\d+)/i)?.[1]
      );
      if (buffer.length < header + 4 + length) return;
      const message = JSON.parse(buffer.subarray(header + 4, header + 4 + length).toString());
      buffer = buffer.subarray(header + 4 + length);
      if (message.method === 'workspace/configuration') send({ id: message.id, result: [config] });
      else messages.push(message);
    }
  });
  /** @param {(message: { id?: number, method?: string, params?: { uri?: string } }) => boolean} predicate */
  const wait = async predicate => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const index = messages.findIndex(predicate);
      if (index !== -1) return messages.splice(index, 1)[0];
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail(`Timed out waiting for server: ${JSON.stringify(messages)}`);
  };
  const request = async (method, params) => {
    const id = nextId++;
    send({ id, method, params });
    const message = await wait(message => message.id === id);
    assert.equal(message.error, undefined);
    return message.result;
  };
  const initialize = async () => {
    await request('initialize', {
      processId: process.pid,
      capabilities: {},
      workspaceFolders: [{ uri: pathToFileURL(cwd).href, name: 'lifecycle' }],
    });
    send({ method: 'initialized', params: {} });
    await wait(message => message.method === NOTIFICATION_MODULE_GRAPH_BUILT);
  };
  return { child, send, wait, request, initialize };
};

test('disabling suppressions publishes diagnostics for suppressed issues', async (/** @type {test.TestContext} */ t) => {
  const cwd = fileURLToPath(new URL('../../knip/fixtures/suppressions', import.meta.url));
  const editor = { severity: 'default', exports: { highlight: {} } };
  const config = { editor, suppressions: { enabled: true } };
  const server = startServer(cwd, t, config);
  await server.initialize();
  assert.equal((await server.request(REQUEST_RESULTS)).suppressedCount, 5);

  config.suppressions.enabled = false;
  await server.request(REQUEST_RESTART);
  assert.equal((await server.request(REQUEST_RESULTS)).suppressedCount, 0);
  const uri = pathToFileURL(path.join(cwd, 'unused.ts')).href;
  const message = await server.wait(msg => msg.method === 'textDocument/publishDiagnostics' && msg.params?.uri === uri);
  assert.equal(message.params.diagnostics[0].message, 'Unused file');

  const olderClient = startServer(cwd, t, { editor });
  await olderClient.initialize();
  assert.equal((await olderClient.request(REQUEST_RESULTS)).suppressedCount, 5);
});

test('offers JSDoc tags when an enum member cannot be removed', async (/** @type {test.TestContext} */ t) => {
  const cwd = fileURLToPath(new URL('../../knip/fixtures/fix-members', import.meta.url));
  const filePath = path.join(cwd, 'enums.ts');
  const uri = pathToFileURL(filePath).href;
  const text = readFileSync(filePath, 'utf8');
  const server = startServer(cwd, t);
  await server.initialize();
  server.send({
    method: 'textDocument/didOpen',
    params: { textDocument: { uri, languageId: 'typescript', version: 1, text } },
  });
  const { params } = await server.wait(
    msg => msg.method === 'textDocument/publishDiagnostics' && msg.params?.uri === uri
  );
  const titles = [];
  for (const diagnostic of params.diagnostics) {
    if (!diagnostic.message.includes('Draft')) continue;
    const actions = await server.request('textDocument/codeAction', {
      textDocument: { uri },
      range: diagnostic.range,
      context: { diagnostics: [diagnostic] },
    });
    for (const action of actions) titles.push(action.title);
  }
  assert.deepEqual(titles, ['Add @public JSDoc tag', 'Add @internal JSDoc tag', 'Add @lintignore JSDoc tag']);
});

test('source updates refresh descriptors and notify clients with unchanged empty diagnostics', async t => {
  const cwd = realpathSync(mkdtempSync(path.join(tmpdir(), 'knip-ls-graph-update-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL('../../knip/fixtures/namespaces/namespace-enumerated', import.meta.url), cwd, { recursive: true });
  const server = startServer(cwd, t);
  await server.initialize();
  const filePath = path.join(cwd, 'colors.ts');
  const uri = pathToFileURL(filePath).href;
  const initial = await server.request(REQUEST_FILE_NODE, { uri });
  const before = await server.request(REQUEST_RESULTS);
  for (const issues of Object.values(before.issues)) assert.deepEqual(issues, {});
  writeFileSync(filePath, `\n${readFileSync(filePath, 'utf8')}`);
  server.send({ method: 'workspace/didChangeWatchedFiles', params: { changes: [{ uri, type: 2 }] } });
  await server.wait(message => message.method === NOTIFICATION_MODULE_GRAPH_BUILT);
  const updated = await server.request(REQUEST_FILE_NODE, { uri });
  assert.equal(updated.exports[0].line, initial.exports[0].line + 1);
  assert.deepEqual((await server.request(REQUEST_RESULTS)).issues, before.issues);
});

test('workspace folders reached through a symlink use client paths', async t => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'knip-ls-symlink-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'disk', 'project');
  const shared = path.join(dir, 'disk', 'shared.ts');
  const cwd = path.join(dir, 'link');
  cpSync(new URL('../../knip/fixtures/namespaces/namespace-enumerated', import.meta.url), target, { recursive: true });
  writeFileSync(shared, 'export const shared = 1;\n');
  symlinkSync(target, cwd, 'junction');
  const server = startServer(cwd, t);
  await server.initialize();
  const uri = pathToFileURL(path.join(cwd, 'colors.ts')).href;
  const indexPath = path.join(cwd, 'index.ts');
  const descriptor = await server.request(REQUEST_FILE_NODE, { uri });
  assert.equal(descriptor.exports[0].importLocations[0].filePath, indexPath);
  writeFileSync(
    indexPath,
    "import isOdd from 'is-odd';\nimport { shared } from '../shared.ts';\nimport { red } from './colors.ts';\n\nconsole.log(isOdd, shared, red);\n"
  );
  const changes = [{ uri: pathToFileURL(indexPath).href, type: 2 }];
  server.send({ method: 'workspace/didChangeWatchedFiles', params: { changes } });
  const message = await server.wait(
    msg =>
      msg.method === 'textDocument/publishDiagnostics' &&
      msg.params?.uri === uri &&
      msg.params.diagnostics.some(diagnostic => diagnostic.message.includes('green'))
  );
  assert.equal(message.params.diagnostics.length, 2);
  const { internalImports } = await server.request(REQUEST_FILE_NODE, { uri: pathToFileURL(indexPath).href });
  assert.deepEqual(internalImports.map(item => item.filePath).sort(), [shared, path.join(cwd, 'colors.ts')].sort());
  const { issues } = await server.request(REQUEST_RESULTS);
  assert.equal(issues.exports['colors.ts'].green.filePath, path.join(cwd, 'colors.ts'));
  const { dependenciesUsage } = await server.request(REQUEST_PACKAGE_JSON);
  assert.equal(dependenciesUsage['is-odd'].imports[0].filePath, indexPath);
});

test('older local Knip sessions keep the existing manifest reload fallback without exiting the server', async t => {
  const cwd = realpathSync(mkdtempSync(path.join(tmpdir(), 'knip-ls-legacy-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL('../../vscode-knip/test/fixtures/version-bump', import.meta.url), cwd, { recursive: true });
  mkdirSync(path.join(cwd, 'node_modules'));
  renameSync(path.join(cwd, 'knip'), path.join(cwd, 'node_modules/knip'));
  const server = startServer(cwd, t);
  await server.initialize();
  const before = await server.request(REQUEST_RESULTS);
  assert.ok(before.issues.exports['index.js']['knip-version-1.0.0']);
  const manifestPath = path.join(cwd, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, description: 'updated' }));
  server.send({
    method: 'workspace/didChangeWatchedFiles',
    params: { changes: [{ uri: pathToFileURL(path.join(cwd, 'package.json')).href, type: 2 }] },
  });
  await server.wait(message => message.method === NOTIFICATION_MODULE_GRAPH_BUILT);
  assert.deepEqual((await server.request(REQUEST_RESULTS)).issues, before.issues);
  assert.equal(server.child.exitCode, null);
});

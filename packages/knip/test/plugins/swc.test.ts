import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import swc from '../../src/plugins/swc/index.ts';
import type { PluginCommand } from '../../src/types/config.ts';
import { LoaderError } from '../../src/util/errors.ts';
import { toDependency, toModule } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/swc');

const parsePreamble = (literal: string) => {
  assert(swc.parseConfig);
  return swc.parseConfig(`{"jsc":{"output":{"preamble":${literal}}}}`);
};

test('Read single-quoted strings in SWC configs with comments and URLs', async () => {
  const parseConfig = swc.parseConfig;
  assert(parseConfig);
  assert.deepEqual(await parseConfig(`{"jsc":{"externalHelpers":true},"module":{"type":'commonjs'}}`), {
    jsc: { externalHelpers: true },
    module: { type: 'commonjs' },
  });
  assert.deepEqual(
    await parseConfig(`[/* build */ {"$schema":"https://swc.rs/schema.json","module":{"type":'es6'}},]`),
    [{ $schema: 'https://swc.rs/schema.json', module: { type: 'es6' } }]
  );
  const schema = { $schema: 'https://swc.rs/schema.json' };
  assert.deepEqual(await parseConfig(`// SWC's schema\n{"$schema":'https://swc.rs/schema.json'}`), schema);
  assert.deepEqual(await parseConfig(`{"$schema":'https://swc.rs/schema.json' // schema\n}`), schema);
  assert.deepEqual(await parseConfig(`{/* SWC's schema */ "$schema":'https://swc.rs/schema.json'}`), schema);
  assert.deepEqual(
    await parseConfig(`// src/*.ts\n{"jsc":{"output":{"preamble":"/* ok */"}},"module":{"type":'commonjs'}}`),
    {
      jsc: { output: { preamble: '/* ok */' } },
      module: { type: 'commonjs' },
    }
  );
});

test('Preserve line endings and tabs in multiline SWC preambles', async () => {
  const banner = '/*\n\tES module\r\n*/';
  assert.deepEqual(await parsePreamble(`"${banner}"`), { jsc: { output: { preamble: banner } } });
  const quoted = '// "SWC"\r\n\t/* generated */\n';
  assert.deepEqual(await parsePreamble(`'${quoted}'`), { jsc: { output: { preamble: quoted } } });
  const escapedBackslash = String.raw`\\`;
  assert.deepEqual(await parsePreamble(`"// path${escapedBackslash}\n// next"`), {
    jsc: { output: { preamble: '// path\\\n// next' } },
  });
});

test('Preserve escapes and apostrophes in SWC config strings', async () => {
  assert.deepEqual(await parsePreamble(String.raw`'/* C:\\dev\\it\'s "quoted" \\" */'`), {
    jsc: { output: { preamble: String.raw`/* C:\dev\it's "quoted" \" */` } },
  });
  assert.deepEqual(await parsePreamble(String.raw`"/* \"it's 'entry'\" */"`), {
    jsc: { output: { preamble: `/* "it's 'entry'" */` } },
  });
});

test('Reject invalid quote escapes in SWC strings', async () => {
  await assert.rejects(async () => parsePreamble(String.raw`'invalid \"'`), LoaderError);
  await assert.rejects(async () => parsePreamble(String.raw`'invalid \\\"'`), LoaderError);
  await assert.rejects(async () => parsePreamble(String.raw`"invalid \'"`), LoaderError);
});

test('Reject escaped line breaks and unterminated multiline SWC strings', async () => {
  const continuation = 'line\\\nbreak';
  await assert.rejects(async () => parsePreamble(`"${continuation}"`), LoaderError);
  await assert.rejects(async () => parsePreamble(`'${continuation}'`), LoaderError);
  await assert.rejects(async () => parsePreamble('"line\nbreak'), LoaderError);
  await assert.rejects(async () => parsePreamble("'line\nbreak"), LoaderError);
});

test('Strip leading byte order marks and reject empty or invalid SWC configs', async () => {
  const parseConfig = swc.parseConfig;
  assert(parseConfig);
  assert.deepEqual(await parseConfig('\uFEFF\uFEFF{}'), {});
  await assert.rejects(async () => parseConfig(''), LoaderError);
  await assert.rejects(async () => parseConfig('  \n'), LoaderError);
  await assert.rejects(async () => parseConfig('  // no config\n'), LoaderError);
  await assert.rejects(async () => parseConfig('jsc:\n  externalHelpers: true'), LoaderError);
  await assert.rejects(async () => parseConfig('{"jsc":{'), LoaderError);
  await assert.rejects(async () => parseConfig('{"jsc":{"externalHelpers":false true}}'), LoaderError);
  await assert.rejects(async () => parseConfig('{jsc:{externalHelpers:true}}'), LoaderError);
  await assert.rejects(async () => parseConfig(`{"module":{"type":'commonjs}}`), LoaderError);
  await assert.rejects(async () => parseConfig(`{} /* don't close`), LoaderError);
});

test('Resolve SWC plugins from the working directory and credit the config owner', async () => {
  const { fromLoad } = await resolveConfigInputs('swc', cwd, join(cwd, 'config/esm.swcrc'));
  assert.deepEqual(fromLoad, [
    toDependency('@swc/helpers', { production: true, dir: cwd, alsoReferenceOwner: true }),
    toDependency('@swc/plugin-emotion', { dir: cwd, alsoReferenceOwner: true }),
    toModule('./plugins/swc_plugin_css_variable.wasm', { dir: cwd }),
  ]);
});

test('Resolve a local SWC plugin from each command that selects the root .swcrc', async () => {
  const resolveConfig = swc.resolveConfig;
  assert(resolveConfig);
  const sub = join(cwd, 'sub');
  const specifier = './plugins/swc_plugin_css_variable.wasm';
  const config = { jsc: { experimental: { plugins: [[specifier, {}]] } } };
  const manifest = createManifest({});
  const inputs = (configArgs: PluginCommand[]) =>
    resolveConfig(config, {
      cwd,
      rootCwd: cwd,
      manifest,
      rootManifest: manifest,
      getManifest: () => undefined,
      pluginName: 'swc',
      config: { config: null, entry: null, project: null },
      configArgs,
      configFileDir: cwd,
      configFileName: '.swcrc',
      configFilePath: join(cwd, '.swcrc'),
      isResolvedConfigFile: false,
      isProduction: false,
      enabledPlugins: ['swc'],
      getInputsFromScripts: () => [],
      getScriptCommands: () => [],
    });
  const explicit = { cwd: sub, args: { _: [], 'config-file': '../.swcrc' } };
  const fromRoot = toModule(specifier, { dir: cwd });
  const fromSub = toModule(specifier, { dir: sub });
  assert.deepEqual(await inputs([{ cwd, args: { _: [] } }, explicit]), [fromRoot, fromSub]);
  assert.deepEqual(await inputs([{ cwd, args: { _: [], swcrc: false } }, explicit]), [fromSub]);
  assert.deepEqual(await inputs([{ cwd: sub, args: { _: [] } }]), [fromRoot]);
  assert.deepEqual(await inputs([{ cwd: sub, args: { ...explicit.args, swcrc: false } }]), [fromSub]);
});

test('Find SWC plugins in .swcrc and configs passed via --config-file', async () => {
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});

test('Find @swc/helpers in an explicit SWC config (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});

test('Credit SWC dependencies declared by the app or the owner of its shared config', async () => {
  const cwd = resolve('fixtures/plugins/swc-workspace');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, baseCounters);
});

test('Credit @swc/helpers in the app using a shared SWC config (strict production)', async () => {
  const cwd = resolve('fixtures/plugins/swc-workspace');
  const options = await createOptions({ cwd, isStrict: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, baseCounters);
});

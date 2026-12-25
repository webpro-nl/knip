import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig, type StaticShape } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { dirname, isAbsolute, isInNodeModules, isSameOrAncestor, join, toAbsolute } from '../../util/path.ts';
import type { PlaywrightProject, PlaywrightTestConfig } from './types.ts';

// https://playwright.dev/docs/test-configuration
// https://github.com/microsoft/playwright/blob/3c14ce782706e0a5c474a7034e5eafbd4fe0b7a4/packages/playwright/src/common/config.ts#L308

const title = 'Playwright';

const enablers = ['@playwright/test'];

const config = ['playwright.config.{js,cjs,mjs,ts,cts,mts}'];

export const entry = ['**/*.@(spec|test).?(c|m)[jt]s?(x)'];

const toEntryPatterns = (project: PlaywrightProject, rootConfig: PlaywrightTestConfig, configDir: string) => {
  const testDir = project.testDir ?? rootConfig.testDir;
  const dir = testDir ? toAbsolute(testDir, configDir) : configDir;
  const projectPatterns = arrayify(project.testMatch);
  const rootPatterns = arrayify(rootConfig.testMatch);
  const patterns = projectPatterns.length ? projectPatterns : rootPatterns.length ? rootPatterns : entry;
  const inputs: Input[] = [];
  for (const pattern of patterns) {
    const id = pattern.startsWith('**/') ? pattern.slice(3) : pattern;
    inputs.push(toEntry(join(dir, '**', id)));
    for (let base = dirname(dir); base !== dirname(base); base = dirname(base)) {
      const specifier = join(base, id);
      if (isSameOrAncestor(dir, specifier)) inputs.push(toEntry(specifier));
    }
  }
  return inputs;
};

const builtinReporters = [
  'dot',
  'line',
  'list',
  'junit',
  'html',
  'blob',
  'json',
  'github',
  'null',
  'failures',
  'perfetto',
  'coverage',
];

const getInputs = (localConfig: PlaywrightTestConfig, options: PluginOptions) => {
  const { configFileDir } = options;

  const inputs: Input[] = [];
  for (const id of arrayify(localConfig.globalSetup)) inputs.push(toEntryPath(toAbsolute(id, configFileDir)));
  for (const id of arrayify(localConfig.globalTeardown)) inputs.push(toEntryPath(toAbsolute(id, configFileDir)));

  const servers = [localConfig.webServer];
  for (const project of localConfig.projects ?? []) servers.push(project.webServer);

  for (const server of servers.flat()) {
    if (!server?.command) continue;
    const dir = server.cwd ? toAbsolute(server.cwd, configFileDir) : configFileDir;
    for (const input of options.getInputsFromScripts(server.command, {
      optionalBinaries: true,
      cwd: dir,
      manifest: options.getManifest(dir) ?? options.manifest,
    })) {
      inputs.push({ ...input, dir: input.dir ?? dir });
    }
  }

  const projects = localConfig.projects ?? [localConfig];

  const reporters = [localConfig.reporter].flat().flatMap(reporter => {
    const name = typeof reporter === 'string' ? reporter : reporter?.[0];
    if (!name || builtinReporters.includes(name)) return [];
    return [name];
  });

  return projects
    .flatMap(project => toEntryPatterns(project, localConfig, configFileDir))
    .concat(reporters.map(id => toModule(id, { optional: isAbsolute(id) && isInNodeModules(id) })))
    .concat(inputs);
};

export const resolveConfig: ResolveConfig<PlaywrightTestConfig> = getInputs;

const webServerShape = { command: true, cwd: true } satisfies StaticShape;

const staticShape = {
  testDir: true,
  testMatch: true,
  globalSetup: true,
  globalTeardown: true,
  reporter: {},
  webServer: webServerShape,
  projects: { testDir: true, testMatch: true, webServer: webServerShape },
} satisfies StaticShape;

const defineConfig = { module: '@playwright/test', name: 'defineConfig' };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStrings = (value: unknown) =>
  value === undefined || typeof value === 'string' || (Array.isArray(value) && value.every(v => typeof v === 'string'));

const isWebServer = (value: unknown) =>
  value === undefined ||
  [value]
    .flat()
    .every(
      s =>
        isObject(s) &&
        (s.command === undefined || typeof s.command === 'string') &&
        (s.cwd === undefined || typeof s.cwd === 'string')
    );

const isStaticConfig = (config: unknown): config is PlaywrightTestConfig =>
  isObject(config) &&
  (config.testDir === undefined || typeof config.testDir === 'string') &&
  isStrings(config.testMatch) &&
  isStrings(config.globalSetup) &&
  isStrings(config.globalTeardown) &&
  (config.reporter === undefined ||
    typeof config.reporter === 'string' ||
    (Array.isArray(config.reporter) &&
      config.reporter.every(r => typeof r === 'string' || (Array.isArray(r) && typeof r[0] === 'string')))) &&
  isWebServer(config.webServer) &&
  (config.projects === undefined ||
    (Array.isArray(config.projects) &&
      config.projects.every(
        p =>
          isObject(p) &&
          (p.testDir === undefined || typeof p.testDir === 'string') &&
          isStrings(p.testMatch) &&
          isWebServer(p.webServer)
      )));

const resolveFromAST: ResolveFromAST = (program, options) => {
  const config = getStaticConfig(program, staticShape, defineConfig);
  if (!isStaticConfig(config)) return { isLoadConfig: true };
  return { inputs: getInputs(config, options), isLoadConfig: false };
};

const toConfigPath = (id: string) => (/\.[cm]?[jt]s$/.test(id) ? id : `./${join(id, 'playwright.config')}`);

const args: Args = {
  positional: true,
  args: (args: string[]) => args.filter(arg => arg !== 'install' && arg !== 'test'),
  alias: { config: ['c'] },
  config: [['config', toConfigPath]],
  resolveInputs: (parsed, { cwd }) => {
    const inputs: Input[] = [];
    for (const value of [...arrayify(parsed.reporter), ...arrayify(parsed['add-reporter'])]) {
      for (const id of value.split(',')) {
        if (!builtinReporters.includes(id)) inputs.push(toModule(id, { dir: cwd }));
      }
    }
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;

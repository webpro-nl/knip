import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig, type StaticShape } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { _glob } from '../../util/glob.ts';
import { type Input, toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { dirname, isAbsolute, isInNodeModules, isSameOrAncestor, join, toAbsolute } from '../../util/path.ts';
import type { PlaywrightProject, PlaywrightTestConfig } from './types.ts';

// https://playwright.dev/docs/test-configuration
// https://github.com/microsoft/playwright/blob/3c14ce782706e0a5c474a7034e5eafbd4fe0b7a4/packages/playwright/src/common/config.ts#L308

const title = 'Playwright';

const enablers = ['@playwright/test'];

const config = ['playwright.config.{js,cjs,mjs,ts,cts,mts}'];

export const entry = ['**/*.@(spec|test).?(c|m)[jt]s?(x)'];

const toEntryPatterns = (project: PlaywrightProject, rootConfig: PlaywrightTestConfig, options: PluginOptions) => {
  const { cwd, configFileDir } = options;
  const testDir = project.testDir ?? rootConfig.testDir;
  const dir = testDir ? toAbsolute(testDir, configFileDir) : configFileDir;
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
  for (const pattern of [project.testMatch ?? rootConfig.testMatch].flat()) {
    if (!(pattern instanceof RegExp)) continue;
    for (const filePath of _glob({ cwd, dir, patterns: ['**/*.?(c|m)[jt]s?(x)'] })) {
      if (filePath.search(pattern) !== -1) inputs.push(toEntryPath(filePath));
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

export const resolveConfig = (localConfig: PlaywrightTestConfig, options: PluginOptions) => {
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

  for (const project of projects) {
    const stylePath = (project.expect ?? localConfig.expect)?.toHaveScreenshot?.stylePath;
    for (const id of arrayify(stylePath)) inputs.push(toEntryPath(toAbsolute(id, configFileDir)));
  }

  const reporters = [localConfig.reporter].flat().flatMap(reporter => {
    const name = typeof reporter === 'string' ? reporter : reporter?.[0];
    if (!name || builtinReporters.includes(name)) return [];
    return [name];
  });

  return projects
    .flatMap(project => toEntryPatterns(project, localConfig, options))
    .concat(reporters.map(id => toModule(id, { optional: isAbsolute(id) && isInNodeModules(id) })))
    .concat(inputs);
};

const webServerShape = { command: true, cwd: true } satisfies StaticShape;

const expectShape = { toHaveScreenshot: { stylePath: true } } satisfies StaticShape;

const projectShape = {
  testDir: true,
  testMatch: true,
  webServer: webServerShape,
  expect: expectShape,
} satisfies Record<keyof PlaywrightProject, StaticShape>;

const staticShape = {
  globalSetup: true,
  globalTeardown: true,
  testDir: true,
  testMatch: true,
  reporter: [{}],
  webServer: webServerShape,
  projects: projectShape,
  expect: expectShape,
} satisfies Record<keyof PlaywrightTestConfig, StaticShape>;

const defineConfig = { module: '@playwright/test', name: 'defineConfig' };

const resolveFromAST: ResolveFromAST = (program, options) => {
  const config: PlaywrightTestConfig | undefined = getStaticConfig(program, staticShape, defineConfig);
  if (!config || Array.isArray(config) || (config.projects !== undefined && !Array.isArray(config.projects))) {
    return { isLoadConfig: true };
  }
  return { inputs: resolveConfig(config, options), isLoadConfig: false };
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

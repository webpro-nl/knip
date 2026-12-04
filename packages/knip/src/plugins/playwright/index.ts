import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { _glob, negate } from '../../util/glob.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { PlaywrightProject, PlaywrightTestConfig } from './types.ts';

// https://playwright.dev/docs/test-configuration

const title = 'Playwright';

const enablers = ['@playwright/test'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['playwright.config.{js,cjs,mjs,ts,cts,mts}'];

export const entry = ['**/*.@(spec|test).?(c|m)[jt]s?(x)'];

// Playwright prefixes string patterns with **/ to match them at any depth
// https://github.com/microsoft/playwright/blob/d0ec25fc1d7cedf7385dbf6a7cb6288b11640988/packages/playwright/src/util.ts#L68-L80
const toPatterns = (value: string | RegExp | Array<string | RegExp> | undefined, dir: string) =>
  [value ?? []]
    .flat()
    .filter((p): p is string => typeof p === 'string')
    .map(pattern => join(dir, pattern.startsWith('**/') ? pattern : `**/${pattern}`));

// Projects inherit testDir, testMatch and testIgnore from the root config
// https://github.com/microsoft/playwright/blob/be480cb5adbb37990e8c7042025ae2dedfdc330a/packages/playwright/src/common/config.ts#L174-L196
const toEntryInputs = async (project: PlaywrightProject, rootConfig: PlaywrightTestConfig, configDir: string) => {
  const testDir = project.testDir ?? rootConfig.testDir;
  const dir = testDir ? toAbsolute(testDir, configDir) : configDir;
  const include = toPatterns(project.testMatch ?? rootConfig.testMatch ?? entry, dir);
  const ignore = toPatterns(project.testIgnore ?? rootConfig.testIgnore, dir);
  if (ignore.length === 0) return include.map(pattern => toEntry(pattern));
  // An ignore pattern only applies to this project, so resolve its files here
  const files = await _glob({ cwd: configDir, patterns: [...include, ...ignore.map(negate)] });
  return Array.from(files, file => toEntryPath(file));
};

const builtinReporters = ['dot', 'line', 'list', 'junit', 'html', 'blob', 'json', 'github', 'null'];

export const resolveConfig: ResolveConfig<PlaywrightTestConfig> = async (localConfig, options) => {
  const { configFileDir } = options;

  const inputs: Input[] = [];
  for (const id of arrayify(localConfig.globalSetup)) inputs.push(toEntryPath(toAbsolute(id, configFileDir)));
  for (const id of arrayify(localConfig.globalTeardown)) inputs.push(toEntryPath(toAbsolute(id, configFileDir)));

  for (const server of [localConfig.webServer].flat()) {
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

  // Only the projects run when there are any
  // https://github.com/microsoft/playwright/blob/be480cb5adbb37990e8c7042025ae2dedfdc330a/packages/playwright/src/common/config.ts#L133-L136
  const projects = localConfig.projects ?? [localConfig];

  const reporters = [localConfig.reporter].flat().flatMap(reporter => {
    const name = typeof reporter === 'string' ? reporter : reporter?.[0];
    if (!name || builtinReporters.includes(name)) return [];
    return [name];
  });

  const entries = await Promise.all(projects.map(project => toEntryInputs(project, localConfig, configFileDir)));

  return entries
    .flat()
    .concat(reporters.map(id => toModule(id)))
    .concat(inputs);
};

const args = {
  positional: true,
  args: (args: string[]) => args.filter(arg => arg !== 'install' && arg !== 'test'),
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  entry,
  resolveConfig,
  args,
};

export default plugin;

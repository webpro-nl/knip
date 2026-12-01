import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { isFile, loadYAML } from '../../util/fs.ts';
import { type Input, isBinary, isDependency } from '../../util/input.ts';
import { isAbsolute, join, relative, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { toShellCommand } from '../../util/scripts.ts';
import type { MoonConfiguration } from './types.ts';

// https://moonrepo.dev/docs

const title = 'moonrepo';

const enablers = ['@moonrepo/cli'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const isRootOnly = true;

const config = ['moon.yml', '**/moon.yml', '.moon/tasks.yml', '.moon/tasks/*.yml'];

const unknownWorkspaceRoot = './__knip_moon_workspace_root__';

const resolveConfig: ResolveConfig<MoonConfiguration> = async (config, options) => {
  if (!config.tasks) return [];

  const { rootCwd } = options;
  const shared = options.configFileName !== 'moon.yml';
  const workspacePath = join(rootCwd, '.moon/workspace.yml');
  const workspace = shared && isFile(workspacePath) ? await loadYAML(workspacePath) : undefined;
  const projects = workspace?.projects;
  const sources = projects?.sources && typeof projects.sources === 'object' ? projects.sources : projects;
  const projectDirs = shared
    ? !Object.keys(config.inheritedBy ?? {}).length && sources && !Array.isArray(sources) && typeof sources === 'object'
      ? Array.from(
          new Set(Object.values(sources).filter((source): source is string => typeof source === 'string')),
          source => toAbsolute(source, rootCwd)
        )
      : []
    : [options.configFileDir];

  const inputs: Input[] = [];
  for (const projectDir of projectDirs.length ? projectDirs : [undefined]) {
    const cwd = projectDir ?? rootCwd;
    const expand = (value: string) =>
      value
        .replaceAll('$workspaceRoot', projectDir ? relative(cwd, rootCwd) : unknownWorkspaceRoot)
        .replaceAll('$projectRoot', projectDir ? '.' : '$projectRoot');
    const toCommand = (value: string | string[]) =>
      Array.isArray(value) ? toShellCommand(value.map(expand)) : expand(value);

    const scripts: string[] = [];
    for (const task of Object.values(config.tasks)) {
      if (task.script) scripts.push(expand(task.script));
      else if (task.command)
        scripts.push(task.args ? toCommand(task.command) + ' ' + toCommand(task.args) : toCommand(task.command));
    }

    for (const input of options.getInputsFromScripts(scripts, {
      cwd,
      manifest: options.getManifest(cwd) ?? options.manifest,
    })) {
      if (projectDir) {
        input.dir ??= cwd;
        inputs.push(input);
      } else if (input.specifier.startsWith(unknownWorkspaceRoot + '/')) {
        input.specifier = './' + input.specifier.slice(unknownWorkspaceRoot.length + 1);
        input.dir = rootCwd;
        inputs.push(input);
      } else if (isBinary(input) || isDependency(input) || isAbsolute(input.specifier)) {
        inputs.push(input);
      }
    }
  }
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  isRootOnly,
  config,
  resolveConfig,
};

export default plugin;

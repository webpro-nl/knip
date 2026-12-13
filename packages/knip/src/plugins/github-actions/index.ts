import type { IsPluginEnabled, Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { hasFileWithExtension } from '../../util/fs.ts';
import { type Input, isDeferResolveEntry, toEntryPath } from '../../util/input.ts';
import { findByKeyDeep } from '../../util/object.ts';
import { join, relative } from '../../util/path.ts';
import type { Job, Runs, Step } from './types.ts';

// https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions

const title = 'GitHub Actions';

const enablers = 'This plugin is enabled when a `.yml` or `.yaml` file is found in the `.github/workflows` folder.';

const isEnabled: IsPluginEnabled = ({ cwd }) => hasFileWithExtension(cwd, '.github/workflows', ['.yml', '.yaml']);

const isRootOnly = true;

const config = ['.github/workflows/*.{yml,yaml}', '.github/**/action.{yml,yaml}'];

const isString = (value: unknown): value is string => typeof value === 'string';

export const getActionDependencies = (config: any, options: PluginOptions) => {
  const { configFileDir, configFileName } = options;
  const isActionManifest = configFileName === 'action.yml' || configFileName === 'action.yaml';
  if (!(isActionManifest && config?.runs?.using?.startsWith('node'))) return [];
  const runs: Runs = config.runs;
  const scripts = [runs.pre, runs.main, runs.post].filter(isString);
  return scripts.map(script => join(configFileDir, script));
};

// Steps in a `parallel` block run like the other steps of the job (GitHub
// rejects a `parallel` block nested in another, so one level is enough)
const flattenSteps = (steps: Step[]): Step[] => {
  const flat: Step[] = [];
  for (const step of steps) {
    if (Array.isArray(step?.parallel)) flat.push(...step.parallel);
    else flat.push(step);
  }
  return flat;
};

const ACTION_PATH_VAR = /\$\{\{\s*github\.action_path\s*\}\}|\$\{GITHUB_ACTION_PATH\}|\$GITHUB_ACTION_PATH/g;

export const resolveConfig: ResolveConfig = async (config, options) => {
  const { rootCwd, getInputsFromScripts, isProduction, getManifest, configFileDir } = options;

  const inputs = new Set<Input>();

  const jobs = findByKeyDeep<Job>(config, 'steps');
  const workflowWorkingDir = config?.defaults?.run?.['working-directory'];

  for (const steps of jobs) {
    if (!Array.isArray(steps.steps)) continue;
    const jobSteps = flattenSteps(steps.steps);
    const action = jobSteps.find(
      step => step.uses?.startsWith('actions/checkout@') && typeof step.with?.path === 'string' && !step.with.repository
    );
    const path = action?.with?.path;
    const jobWorkingDir = steps.defaults?.run?.['working-directory'] ?? workflowWorkingDir;
    for (const step of jobSteps) {
      const workingDir = step['working-directory'] ?? jobWorkingDir;
      const dir = join(rootCwd, path && workingDir ? relative(path, workingDir) : workingDir ? workingDir : '.');
      if (step.run) {
        const manifest = getManifest(dir) ?? options.manifest;
        const actionPath = relative(dir, configFileDir);
        const run = step.run.replace(ACTION_PATH_VAR, actionPath ? `./${actionPath}` : '.');
        for (const input of getInputsFromScripts([run], { optionalBinaries: true, manifest, cwd: dir })) {
          if (path && !workingDir) {
            const checkoutDir = join(rootCwd, path);
            if (input.dir) input.dir = join(rootCwd, relative(checkoutDir, input.dir));
            else if (isDeferResolveEntry(input))
              input.specifier = relative(checkoutDir, join(rootCwd, input.specifier));
          }
          if (isProduction) Object.assign(input, { optional: true });
          inputs.add({ ...input, dir: input.dir ?? dir });
        }
      }
    }
  }

  return [...inputs, ...getActionDependencies(config, options).map(id => toEntryPath(id))];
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

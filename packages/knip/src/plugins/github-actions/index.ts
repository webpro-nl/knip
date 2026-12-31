import type { IsPluginEnabled, Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { hasFileWithExtension } from '../../util/fs.ts';
import { type Input, isDeferResolveEntry, toConfig, toEntryPath, toProject } from '../../util/input.ts';
import { findByKeyDeep } from '../../util/object.ts';
import { isSameOrAncestor, join, relative } from '../../util/path.ts';
import type { Job, Runs, Step } from './types.ts';

// https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions

const title = 'GitHub Actions';

const enablers = 'This plugin is enabled when a `.yml` or `.yaml` file is found in the `.github/workflows` folder.';

const isEnabled: IsPluginEnabled = ({ cwd }) => hasFileWithExtension(cwd, '.github/workflows', ['.yml', '.yaml']);

const isRootOnly = true;

const config = ['.github/workflows/*.{yml,yaml}', '.github/**/action.{yml,yaml}'];

const isString = (value: unknown): value is string => typeof value === 'string';

export const isAssumeArtifact = (specifier: string) => /^(?:\.\.\/)*(dist|build)\//.test(specifier);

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
  const isBundle = (file: string) =>
    !isSameOrAncestor(join(rootCwd, '.github'), configFileDir) && isAssumeArtifact(relative(configFileDir, file));

  for (const steps of jobs) {
    if (!Array.isArray(steps.steps)) continue;
    const jobSteps = flattenSteps(steps.steps);
    const action = jobSteps.find(
      step => step.uses?.startsWith('actions/checkout@') && typeof step.with?.path === 'string' && !step.with.repository
    );
    const path = action?.with?.path;
    const jobWorkingDir = steps.defaults?.run?.['working-directory'] ?? workflowWorkingDir;
    for (const step of jobSteps) {
      if (step.uses?.startsWith('./')) {
        const actionDir = join(rootCwd, path ? relative(path, step.uses) : step.uses);
        if (isSameOrAncestor(rootCwd, actionDir)) {
          inputs.add(toConfig('github-actions', join(actionDir, 'action.yml')));
          inputs.add(toConfig('github-actions', join(actionDir, 'action.yaml')));
        }
      }
      const workingDir = step['working-directory'] ?? jobWorkingDir;
      const dir = join(rootCwd, path && workingDir ? relative(path, workingDir) : workingDir ? workingDir : '.');
      if (step.run) {
        const manifest = getManifest(dir) ?? options.manifest;
        const actionPath = relative(dir, configFileDir);
        const run = step.run.replace(ACTION_PATH_VAR, actionPath ? `./${actionPath}` : '.');
        for (const input of getInputsFromScripts([run], { optionalBinaries: true, manifest, cwd: dir })) {
          if (isDeferResolveEntry(input) && path && !workingDir) {
            input.specifier = relative(join(dir, path), join(rootCwd, input.specifier));
          }
          if (isProduction) Object.assign(input, { optional: true });
          const file = join(input.dir ?? dir, input.specifier);
          if (isDeferResolveEntry(input) && isBundle(file)) inputs.add(toProject(`!${relative(options.cwd, file)}`));
          else inputs.add({ ...input, dir: input.dir ?? dir });
        }
      }
    }
  }

  for (const file of getActionDependencies(config, options)) {
    if (isBundle(file)) inputs.add(toProject(`!${relative(options.cwd, file)}`));
    else inputs.add(toEntryPath(file));
  }
  return [...inputs];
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

import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toEntryPath } from '../../util/input.ts';
import { extname, isAbsolute, isSameOrAncestor, toAbsolute, toPosix } from '../../util/path.ts';
import type { PM2Application, PM2Config } from './types.ts';

// https://pm2.keymetrics.io/docs/usage/application-declaration/
// https://github.com/Unitech/pm2/blob/v7.1.4/lib/Common.js
// https://github.com/Unitech/pm2/blob/v7.1.4/lib/API/schema.json
// https://github.com/Unitech/pm2/blob/v7.1.4/lib/God/ForkMode.js

const title = 'pm2';

const enablers = ['pm2'];

const config = ['pm2.config.{json,js,cjs,mjs}', 'ecosystem.config.{json,js,cjs,mjs}'];

const isScriptFile = (value: string) => value.includes('/') || extname(value) !== '';

const addApplicationInputs = (application: PM2Application, inputs: Input[], options: PluginOptions) => {
  const { cwd } = options;
  const appDir = toPosix(application.cwd ?? '');
  const dir = isAbsolute(appDir) && !isSameOrAncestor(cwd, appDir) ? cwd : toAbsolute(appDir, cwd);
  const { script } = application;
  if (script && isScriptFile(script)) inputs.push(toEntryPath(script, { dir }));

  const interpreter = application.exec_interpreter || application.interpreter || 'node';
  const args = [application.node_args || application.interpreter_args || []].flat();
  const command = [interpreter, ...args].join(' ');
  for (const input of options.getInputsFromScripts(command, { optionalBinaries: true, cwd: dir }))
    inputs.push({ ...input, dir: input.dir ?? dir });
};

const resolveConfig: ResolveConfig<PM2Config> = (config, options) => {
  const inputs: Input[] = [];

  if (Array.isArray(config)) {
    for (const application of config) addApplicationInputs(application, inputs, options);
    return inputs;
  }

  addApplicationInputs(config, inputs, options);

  if (!config.apps) return inputs;

  const applications = Array.isArray(config.apps) ? config.apps : [config.apps];
  for (const application of applications) addApplicationInputs(application, inputs, options);

  return inputs;
};

const isConfigFile = (id: string) => /\.(json|ya?ml|config\.[cm]?js)$/.test(id);

const args: Args = {
  binaries: ['pm2', 'pm2-dev', 'pm2-docker', 'pm2-runtime'],
  boolean: ['attach', 'f', 'json', 'raw', 'time', 'update-env', 'wait-ready'],
  positional: ({ _: [command, ...files] }) =>
    (command === 'start' ? files : command ? [command] : []).filter(id => isScriptFile(id) && !isConfigFile(id)),
  resolveInputs: (parsed, { cwd }) => parsed._.filter(isConfigFile).map(id => toConfig('pm2', id, { dir: cwd })),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;

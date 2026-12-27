import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toEntryPath } from '../../util/input.ts';
import { extname, isAbsolute, join } from '../../util/path.ts';
import type { PM2Application, PM2Config } from './types.ts';

// https://pm2.keymetrics.io/docs/usage/application-declaration/
// https://github.com/Unitech/pm2/blob/v7.1.4/lib/Common.js

const title = 'pm2';

const enablers = ['pm2'];

const config = ['pm2.config.{json,js,cjs,mjs}', 'ecosystem.config.{json,js,cjs,mjs}'];

const isScriptFile = (value: string) => value.includes('/') || extname(value) !== '';

const addApplicationEntry = (application: PM2Application, entries: Input[], cwd: string) => {
  const dir = application.cwd && !isAbsolute(application.cwd) ? join(cwd, application.cwd) : cwd;
  const { script } = application;
  if (script && isScriptFile(script)) entries.push(toEntryPath(script, { dir }));
};

const resolveConfig: ResolveConfig<PM2Config> = (config, { cwd }) => {
  const entries: Input[] = [];

  if (Array.isArray(config)) {
    for (const application of config) addApplicationEntry(application, entries, cwd);
    return entries;
  }

  addApplicationEntry(config, entries, cwd);

  if (!config.apps) return entries;

  const applications = Array.isArray(config.apps) ? config.apps : [config.apps];
  for (const application of applications) addApplicationEntry(application, entries, cwd);

  return entries;
};

const isConfigFile = (id: string) => /\.(json|ya?ml|config\.[cm]?js)$/.test(id);

const args: Args = {
  binaries: ['pm2', 'pm2-dev', 'pm2-docker', 'pm2-runtime'],
  boolean: ['attach', 'f', 'force', 'merge-logs', 'raw', 'time', 'update-env', 'wait-ready'],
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

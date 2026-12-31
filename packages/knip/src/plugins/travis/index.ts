import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { isFile } from '../../util/fs.ts';

// https://docs.travis-ci.com/user/customizing-the-build/
// https://docs.travis-ci.com/user/job-lifecycle/
// https://docs.travis-ci.com/user/deployment/script/

const title = 'Travis CI';

const enablers = 'This plugin is enabled when a `.travis.yml` file is found in the root folder.';

const isEnabled: IsPluginEnabled = ({ cwd }) => isFile(cwd, '.travis.yml');

const isRootOnly = true;

const config = ['.travis.yml'];

const phases = [
  'before_install',
  'install',
  'before_script',
  'script',
  'after_success',
  'after_script',
  'before_deploy',
  'after_deploy',
];

const resolveConfig: ResolveConfig = async (config, options) => {
  if (!config) return [];

  const scripts: string[] = [];
  for (const job of [config, config.jobs?.include, config.matrix?.include].flat()) {
    if (!job) continue;
    for (const phase of phases) scripts.push(...arrayify(job[phase]));
    for (const deploy of [job.deploy].flat()) scripts.push(...arrayify(deploy?.script));
  }

  return options.getInputsFromScripts(scripts, { optionalBinaries: true });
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

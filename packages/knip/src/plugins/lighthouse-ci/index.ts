import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toDependency, toEntryPath } from '../../util/input.ts';
import type { LighthouseCiConfig } from './types.ts';

// https://googlechrome.github.io/lighthouse-ci/docs/configuration.html
// https://github.com/GoogleChrome/lighthouse-ci/blob/v0.18.0/packages/utils/src/lighthouserc.js#L20-L33
// https://github.com/GoogleChrome/lighthouse-ci/blob/v0.18.0/packages/cli/src/collect/puppeteer-manager.js#L28-L122

const title = 'Lighthouse CI';

const enablers = ['@lhci/cli'];

const config = ['{.,}lighthouserc.{cjs,mjs,js,json,yml,yaml}'];

const resolveConfig: ResolveConfig<LighthouseCiConfig> = (config, options) => {
  const { puppeteerScript, startServerCommand } = config.ci?.collect ?? {};
  const inputs: Input[] = [];
  if (puppeteerScript) {
    inputs.push(toEntryPath(puppeteerScript, { dir: options.cwd }), toDependency('puppeteer', { optional: true }));
  }
  if (startServerCommand) {
    inputs.push(...options.getInputsFromScripts(startServerCommand, { optionalBinaries: true }));
  }
  return inputs;
};

const args: Args = {
  binaries: ['lhci'],
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;

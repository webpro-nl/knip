import type { Plugin, RegisterVisitors, ResolveConfig } from '../../types/config.ts';
import { findWebpackDependenciesFromConfig } from '../webpack/index.ts';
import type { WebpackConfig } from '../webpack/types.ts';
import { createRequireContextVisitor } from '../webpack/visitors/requireContext.ts';

// https://rspack.rs/config/

const title = 'Rspack';

const enablers = ['@rspack/core'];

const config = ['rspack.config*.{js,ts,mjs,mts,cjs,cts}'];

export const resolveConfig: ResolveConfig<WebpackConfig> = async (localConfig, options) => {
  const inputs = await findWebpackDependenciesFromConfig(localConfig, options);

  return inputs.filter(input => !input.specifier.startsWith('builtin:'));
};

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createRequireContextVisitor(ctx));
};

const args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  registerVisitors,
  args,
};

export default plugin;

import type { Plugin } from '../../types/config.ts';

// https://github.com/sverweij/dependency-cruiser

const title = 'dependency-cruiser';

const enablers = ['dependency-cruiser'];

const entry = ['.dependency-cruiser.{js,cjs,mjs,json}'];

const args = {
  binaries: ['depcruise', 'dependency-cruise', 'dependency-cruiser', 'depcruise-baseline'],
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;

import type { Plugin } from '../../types/config.ts';

// https://vike.dev

const title = 'Vike';

const enablers = ['vike'];

const patterns = ['{pages,renderer}/**/+*.{js,jsx,ts,tsx,vue,react,solid}'];

const production = [...patterns, ...patterns.map(pattern => `*/${pattern}`)];

const plugin: Plugin = {
  title,
  enablers,
  production,
};

export default plugin;

import type { Plugin } from '../../types/config.ts';

// https://github.com/eslint-community/eslint-doc-generator#configuration-file
// Uses cosmiconfig with default searchPlaces
// https://github.com/eslint-community/eslint-doc-generator/blob/v3.7.1/lib/cli.ts#L62
// https://github.com/cosmiconfig/cosmiconfig/blob/v9.0.0/src/defaults.ts#L10

const title = 'eslint-doc-generator';

const enablers = ['eslint-doc-generator'];

const entry = [
  '.eslint-doc-generatorrc.{js,ts,cjs,mjs}',
  '.config/eslint-doc-generatorrc.{js,ts,cjs,mjs}',
  'eslint-doc-generator.config.{js,ts,cjs,mjs}',
];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;

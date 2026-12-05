import { readFileSync } from 'node:fs';

const { browserslist } = JSON.parse(readFileSync(new URL('dist/package.json', import.meta.url), 'utf8'));

export default [
  {
    files: ['dist/**/*.js'],
    languageOptions: {
      parserOptions: {
        parser: '@babel/eslint-parser',
      },
    },
    settings: {
      targets: browserslist,
    },
  },
];

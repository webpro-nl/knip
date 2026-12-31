import babelParser from '@babel/eslint-parser';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const parserOptions = {
  requireConfigFile: false,
  babelOptions: {
    plugins: [['@babel/plugin-proposal-decorators', { decoratorsBeforeExport: true }], 'transform-class-properties'],
    presets: ['@babel/env'],
  },
};

export default [
  ...compat.extends('next/core-web-vitals', 'plugin:unicorn/recommended'),
  {
    files: ['**/*.js'],
    languageOptions: { parser: babelParser, parserOptions },
  },
];

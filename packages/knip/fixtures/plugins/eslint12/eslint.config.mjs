import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const __dirname = dirname(fileURLToPath(import.meta.url));

const compat = new FlatCompat({ baseDirectory: __dirname });

export default [
  ...compat.extends('next/core-web-vitals', 'plugin:unicorn/recommended'),
  ...compat.plugins('jsdoc'),
  ...compat.config({
    extends: ['plugin:regexp/recommended'],
    plugins: ['promise'],
  }),
];

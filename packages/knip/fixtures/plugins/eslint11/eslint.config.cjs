const { FlatCompat: Compat } = require('@eslint/eslintrc');

const compat = new Compat({ baseDirectory: __dirname });

module.exports = [
  ...compat.plugins('jsdoc'),
  ...compat.config({
    parser: 'hermes-eslint',
    extends: ['plugin:regexp/recommended'],
    plugins: ['promise'],
    overrides: [
      {
        files: ['**/*.ts'],
        parser: '@typescript-eslint/parser',
        extends: ['plugin:@typescript-eslint/recommended'],
        plugins: ['jest'],
      },
    ],
  }),
];

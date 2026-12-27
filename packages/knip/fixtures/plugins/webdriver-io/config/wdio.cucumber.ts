export const config = {
  framework: 'cucumber',
  cucumberOpts: {
    requireModule: ['tsx', ['@babel/register', { extensions: ['.ts'] }]],
    require: ['./steps/**/*.steps.ts'],
    import: ['./support/hooks.ts'],
  },
};

export default {
  hooks: {
    'before:init': 'node scripts/check-release.js',
  },
};

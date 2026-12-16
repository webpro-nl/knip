module.exports = {
  tagFormat: 'herbs-v${version}',
  preset: 'express',
  plugins: [
    ['@semantic-release/commit-analyzer', { preset: 'atom' }],
    ['@semantic-release/commit-analyzer', { preset: 'ember' }],
  ],
};

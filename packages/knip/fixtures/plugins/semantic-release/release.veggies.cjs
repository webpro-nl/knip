module.exports = {
  tagFormat: 'veggies-v${version}',
  plugins: [['semantic-release-slack-bot', { config: 'slack-config', preset: 'slack' }]],
};

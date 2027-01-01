module.exports = {
  apps: [
    { name: 'api', script: 'src/server.js' },
    { name: 'webhook', cwd: __dirname, script: './webhook.js' },
  ],
};

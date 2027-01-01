const path = require('node:path');

module.exports = {
  apps: [{ name: 'jobs', cwd: path.join(__dirname, '../..'), script: 'run.js' }],
};

const chai = { use() {} };
const prettier = {};

chai.use(require('./lib/passed-argument'));

const languages = { js: require('./lib/passed-value') };

const rules = new Map([['no-var', () => require('./lib/passed-arrow')]]);

const loadCompiled = () => {
  return require('./lib/passed-return');
};

const plugins = [require('./lib/passed-element')];

prettier.util = require('./lib/passed-property');

const interfaces = { ...require('./lib/passed-spread') };

const versions = Object.keys(require('./lib/passed-keys'));

require('./lib/bare');

chai.use(process.env.CI ? require('./lib/conditional') : languages);

[rules, loadCompiled, plugins, interfaces, versions];

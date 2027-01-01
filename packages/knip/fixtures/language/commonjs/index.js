require('side-effects');
require('./odd');
const path = require('node:path');
const { named: renamed } = require('aliased-binding');
const defaultName = require('default-identifier');
const { named } = require('named-object-binding');
const all = require('./dir/mod');
const { staticResolve } = require('./dir/mod');
const { add } = require('./dir/exports');
const ts = require('./ts-ext');
const assigned = require('./dir/members').assigned;
const inArray = [require('./dir/members').inArray];
require('./dir/members').called();
const computed = require('./dir/members')['computed'];
const utils = require('./lib/assigned');
const emberAppUtils = require('./lib/shorthand');
const mergeTrees = require('./lib/mixed');
const globals = require('./lib/computed');
const reporters = require('./lib/exposed');
require('./cast');
require('./interop.mjs');
require('./passed');

let sandboxContext;
if (process.env.NODE_ENV !== 'production') sandboxContext = require('./lib/late');

const dynamicRequire = value => {
  return require(`./dir/${value}`);
};

const templateStringExternal = value => {
  return require('no-substitution-tpl-literal');
};

const templateStringInternal = value => {
  const baz = require('./dir/mod1');
  const { identifier } = require('./dir/mod1');

  baz;
  identifier;
};

const requireResolve = value => {
  return require.resolve('./dir/mod2');
};

const requireExportedShorthandsHeuristic = value => {
  const { identifier9, identifier10 } = require('./dir/mod3');
  [identifier9, identifier10];
};

const staticResolve2 = () => {
  return require.resolve('string-literal-resolve');
};

const staticResolve3 = () => {
  return require.resolve('resolved');
};

const dynamicResolve = () => {
  return require.resolve(path.join(process.cwd(), 'package.json'));
};

const shadowed = utils => utils.clamp(1, [0, 2]);

const latestGlobals = ecmaVersion => globals[`es${ecmaVersion}`];

utils.isString(utils.missing);
emberAppUtils.normalizeUrl('/');
mergeTrees.isEmptyTree(mergeTrees([]));
exports.reporters = reporters;
sandboxContext?.clearAllModuleContexts();

renamed;
defaultName;
named;
all;
staticResolve;
add;
assigned;
inArray;
computed;

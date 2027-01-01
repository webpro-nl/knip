const binding = require('./lib/typed') as typeof import('./lib/typed');

binding.getModuleNamedExports('module.js');

let streamOps: typeof import('./lib/typed-late');
streamOps = require('./lib/typed-late') as typeof import('./lib/typed-late');

streamOps.streamToBuffer();

const lazyModule = <T>(load: () => T) => load;

lazyModule(() => require('./lib/typed-lazy') as typeof import('./lib/typed-lazy'));

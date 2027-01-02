import * as options from './options.ts';

navigator.serviceWorker.register('/sw.js?v=1', options);
navigator.serviceWorker.register('/generated.js');
navigator.serviceWorker.register('./unused.js');
navigator.serviceWorker.getRegistration('/unused.js');
window.plugins.register('/unused.js');

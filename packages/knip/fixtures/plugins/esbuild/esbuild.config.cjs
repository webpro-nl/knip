const { join } = require('node:path');
const esbuild = require('esbuild');

esbuild.build({
  entryPoints: [join(__dirname, 'src/options.ts')],
  inject: [join(__dirname, 'src/global-shim.ts')],
  bundle: true,
  outdir: 'dist',
});

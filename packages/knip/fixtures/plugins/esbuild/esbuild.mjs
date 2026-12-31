import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: [{ in: 'src/extension.ts', out: 'src/unused.ts' }, 'src/worker.ts'],
  inject: ['src/process-shim.ts'],
  bundle: true,
  outdir: 'dist',
});

const entryPoints = [{ in: 'src/background.ts', out: 'background' }];
await esbuild.build({ entryPoints, outdir: 'dist' });

/* oxlint-disable no-useless-escape */
/* oxlint-disable no-template-curly-in-string */
import assert from 'node:assert/strict';
import test from 'node:test';
import { _getInputsFromScripts } from '../../src/binaries/index.ts';
import type { PluginCommand } from '../../src/types/config.ts';
import { type Input, toAlias, toBinary, toCatalog, toConfig, toModule, toEntryPath, toDependency, toEntry } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/binaries');
const containingFilePath = join(cwd, 'package.json');
const toManifest = (scriptNames: string[] = []) => createManifest({ scripts: Object.fromEntries(scriptNames.map(name => [name, ''])) });
const pkgScripts = { cwd, manifest: toManifest(['program', 'spl:t']) };
const withEnv = { cwd, manifest: createManifest({ scripts: { 'with-env': 'node --import tsx', loop: 'pnpm loop' } }) };
const lifecycle = { cwd, manifest: createManifest({ scripts: { start: 'node --import tsx', test: 'node --import tsx' } }) };
const withBuild = { cwd, manifest: createManifest({ scripts: { build: 'node' } }) };
const withCheck = { cwd, manifest: createManifest({ scripts: { check: 'node' } }) };
const forwardedArgs = { cwd, isForwardedArgs: true };
const opt = { optional: true };

const js = toEntryPath('./script.js', opt);
const ts = toEntryPath('./main.ts', opt);
const req = toModule('./require.js');

type Manifest = ReturnType<typeof toManifest>;
type T = (
  script: string | string[],
  dependencies: Input[],
  options?: {
    cwd?: string;
    containingFilePath?: string;
    manifestDir?: string;
    activeScript?: { name: string; dir: string };
    manifest?: Manifest;
    getManifest?: (dir: string) => Manifest | undefined;
  }
) => void;
const t: T = (script, dependencies = [], options = { cwd }) =>
  assert.deepEqual(
    _getInputsFromScripts(script, {
      cwd,
      rootCwd: cwd,
      manifest: toManifest(),
      rootManifest: undefined,
      getManifest: () => ({ ...(options.manifest ?? toManifest()) }),
      containingFilePath,
      ...options,
    }),
    dependencies
  );

test('capture config arguments only in the known shell directory', () => {
  const vite: PluginCommand[] = [];
  const options = { cwd, configArgsByPlugin: { vite } };
  const sub = { dir: join(cwd, 'sub') };
  t(['(cd sub && pnpm exec vite build --mode docs); vite build --mode site', 'cd sub && vite build --mode extra', 'vite build --mode root'], [toBinary('cd'), toBinary('vite', sub), toBinary('vite'), toBinary('cd'), toBinary('vite', { dir: cwd }), toBinary('vite')], options);
  t(
    ['(cd $DIR && pnpm exec vite build --mode docs); vite build --mode preview', 'cd $DIR && vite build --mode extra', 'pushd sub && vite build --mode extra && popd && vite build --mode extra'],
    [toBinary('cd'), toBinary('vite'), toBinary('vite'), toBinary('cd'), toBinary('vite'), toBinary('pushd'), toBinary('vite'), toBinary('popd'), toBinary('vite')],
    options
  );
  assert.deepEqual(
    vite.map(command => [command.args.mode, command.cwd]),
    [
      ['docs', sub.dir],
      ['site', cwd],
      ['extra', sub.dir],
      ['root', cwd],
      ['preview', cwd],
    ]
  );
});

test('getInputsFromScripts (cd)', () => {
  const dir = join(cwd, 'dir');
  const node = toBinary('node', { dir: cwd });
  const index = toEntryPath('./index.js', { ...opt, dir });
  const inDir = [toBinary('cd'), node, index];
  t('cd dir && node ./index.js', inDir);
  t('cd dir; node ./index.js', inDir);
  t('cd dir\nnode ./index.js', inDir);
  t('cd ./dir/ && node ./index.js', inDir);
  t(`cd ${dir} && node ./index.js`, inDir);
  t('cd dir || exit 1\nnode ./index.js', [toBinary('cd'), toBinary('exit'), node, index]);
  t('node ./script.js && cd dir && node ./index.js', [toBinary('node'), js, ...inDir]);
  t('cd dir && cd .. && node ./script.js', [toBinary('cd'), toBinary('cd'), toBinary('node'), js]);
  t('cd dir && node --test "checks/*.js"', [toBinary('cd'), node, toEntry('checks/*.js', { dir })]);
  t('cd dir && bun run ./index', [toBinary('cd'), toBinary('bun', { dir }), toEntryPath(join(dir, 'index.js'), { ...opt, dir })]);
  t('cd .. && node ./script.js', [toBinary('cd'), toBinary('node'), toEntryPath('./script.js', { ...opt, dir: cwd })], { cwd: dir });
});

test('getInputsFromScripts (cd and binaries)', () => {
  const dir = join(cwd, 'packages/lib');
  const config = toConfig('typescript', 'tsconfig.build.json', { dir });
  const tsc = toBinary('tsc', { dir: cwd });
  t('cd packages/lib && tsc -p tsconfig.build.json', [toBinary('cd'), tsc, config]);
  t('cd packages/lib && cross-env NODE_ENV=production tsc -p tsconfig.build.json', [toBinary('cd'), toBinary('cross-env'), tsc, config]);
  t('cd packages/lib && pnpm exec tsc -p tsconfig.build.json', [toBinary('cd'), toBinary('tsc', { dir }), config]);
  t('cd packages/lib && pnpm exec program', [toBinary('cd'), toBinary('program', { dir })]);
  t('cd packages/lib && npx tsc -p tsconfig.build.json', [toBinary('cd'), toBinary('tsc', { ...opt, dir }), config]);
  t('pnpm build && cd examples/studios/movies-studio && sanity deploy', [toBinary('cd'), toBinary('sanity')], { cwd, manifest: toManifest(['build']) });
});

test('getInputsFromScripts (cd in a shell of its own)', () => {
  const dir = join(cwd, 'dir');
  const node = toBinary('node', { dir: cwd });
  const index = toEntryPath('./index.js', { ...opt, dir });
  t('(cd dir && node ./index.js); node ./script.js', [toBinary('cd'), node, index, toBinary('node'), js]);
  t('cd dir && (node ./index.js)', [toBinary('cd'), node, index]);
  t('cd dir | cat; node ./script.js', [toBinary('cd'), toBinary('cat'), toBinary('node'), js]);
  t('cd dir & node ./script.js', [toBinary('cd'), toBinary('node'), js]);
  t('echo $(cd dir && node ./index.js) && node ./script.js', [toBinary('echo'), toBinary('cd'), node, index, toBinary('node'), js]);
  t('build() { cd dir; }; node ./script.js', [toBinary('cd'), toBinary('node'), js]);
  const sim = toBinary('bun', { dir: join(cwd, 'apps/sim') });
  const realtime = toBinary('bun', { dir: join(cwd, 'apps/realtime') });
  const inputs = [toBinary('concurrently'), toBinary('cd'), sim, toBinary('cd'), realtime, toBinary('node'), js];
  t('concurrently "cd apps/sim && bun run dev" "cd apps/realtime && bun run dev"; node ./script.js', inputs, { cwd, manifest: toManifest(['dev']) });
});

test('getInputsFromScripts (cd to an unknown directory)', () => {
  const unchanged = [toBinary('cd'), toBinary('node'), js];
  t('cd $DIR && node ./script.js', unchanged);
  t('cd ${INIT_CWD:-.} && node ./script.js', unchanged);
  t('cd "$DIR/dir" && node ./script.js', unchanged);
  t('cd - && node ./script.js', unchanged);
  t('cd ~ && node ./script.js', unchanged);
  t('cd ~/dir && node ./script.js', unchanged);
  t('cd && node ./script.js', unchanged);
  t('cd $(git rev-parse --show-toplevel) && node ./script.js', [toBinary('cd'), toBinary('git'), toBinary('node'), js]);
  t('pushd dir && node ./script.js && popd', [toBinary('pushd'), toBinary('node'), js, toBinary('popd')]);
  t('cd $DIR && node ./index.js && cd .. && node ./script.js', [toBinary('cd'), toBinary('node'), toEntryPath('./index.js', opt), toBinary('cd'), toBinary('node'), js]);
  t('cd $DIR && concurrently "cd dir && node ./index.js"', [toBinary('cd'), toBinary('concurrently'), toBinary('cd'), toBinary('node'), toEntryPath('./index.js', opt)]);
});

test('getInputsFromScripts (cd to another workspace)', () => {
  const lib = join(cwd, 'packages/lib');
  const dir = join(cwd, 'dir');
  const manifest = createManifest({ scripts: { build: 'tsc -p tsconfig.build.json', start: 'bun ./index.js' } });
  const workspaces = { cwd, getManifest: (path: string) => (path === lib || path === dir ? manifest : undefined) };
  const tsc = [toBinary('tsc', { dir: lib }), toConfig('typescript', 'tsconfig.build.json', { dir: lib })];
  t('cd packages/lib && pnpm build', [toBinary('cd')], workspaces);
  t('pnpm build && cd packages/lib && pnpm build', [toBinary('build'), toBinary('cd')], workspaces);
  t('cd packages/lib && cd ../.. && pnpm build', [toBinary('cd'), toBinary('cd'), toBinary('build')], workspaces);
  t('cd packages/lib && pnpm run build --watch', [toBinary('cd'), ...tsc], workspaces);
  t('cd packages && pnpm --dir lib exec tsc -p tsconfig.build.json', [toBinary('cd'), ...tsc], workspaces);
  const fromFile = { ...workspaces, manifestDir: join(cwd, '..') };
  t('cd dir && pnpm start --watch', [toBinary('cd'), toBinary('bun', { dir }), toEntryPath(join(dir, 'index.js'), { ...opt, dir })], fromFile);
});

test('getInputsFromScripts (unknown programs)', () => {
  t('program', [toBinary('program')]);
  t(['program', 'program'], [toBinary('program'), toBinary('program')]);
  t('program -short --long args', [toBinary('program')]);
  t('program && program2', [toBinary('program'), toBinary('program2')]);
  t('program -x && exec -y -- program2 -z', [toBinary('program'), toBinary('exec')]);
  t('program -x; exec -y -- program2', [toBinary('program'), toBinary('exec')]);
  t('program script.js -- program2', [toBinary('program')]);
  t("program '*.js' -- program2", [toBinary('program')]);
  t('program -s .', [toBinary('program')]);
  t('program command', [toBinary('program')]);
  t('adb install -r android/app/app-dev-debug.apk', [toBinary('adb')]);
  t('./wait-for-postgres.sh -h localhost -p 5433 -U dev -r 10', [toEntry('./wait-for-postgres.sh')]);
});

test('getInputsFromScripts (unknown scripts)', () => {
  t('./script.sh -r 10', [toEntry('./script.sh')]);
  t('target/release/mytool run', [toEntry('target/release/mytool')]);
  t('/opt/example-tool --batch', []);
});

test('getInputsFromScripts (node)', () => {
  t('node script.js', [toBinary('node'), toEntryPath('script.js', opt)]);
  t('node dist/index.js', [toBinary('node'), toEntryPath('dist/index.js', opt)]);
  t('./script.js', [toEntry('./script.js')]);
  t('node --watch ./script.js', [toBinary('node'), js]);
  t('node script', [toBinary('node'), toEntryPath('script', opt)]);
  t('node ./script.js build', [toBinary('node'), js]);
  t('node -- ./script.js', [toBinary('node'), js]);
  t('node -e "console.log(1)" -- ./script.js', [toBinary('node')]);
  t('node -e "" -- ./script.js', [toBinary('node')]);
  t('node -p 0 -- ./script.js', [toBinary('node')]);
  t('node --eval="console.log(1)" -- ./script.js', [toBinary('node')]);
  t('node -- --version', [toBinary('node')]);
  t('node --run start -- ./script.js', [toBinary('node')]);
  t('node --no-addons --no-addons -- ./script.js', [toBinary('node'), js]);
  t('node --test -- "checks/*.js"', [toBinary('node'), toEntry('checks/*.js')]);
});

test('getInputsFromScripts (node options end at the script)', () => {
  t('node ./script.js -r spec', [toBinary('node'), js]);
  t('node ./script.js --import unused-dep', [toBinary('node'), js]);
  t('node ./script.js --test-reporter ./reporter.js', [toBinary('node'), js]);
  t('node ./script.js -- --import unused-dep', [toBinary('node'), js]);
  t('node --trace-uncaught ./script.js', [toBinary('node'), js]);
  t('node --max-old-space-size=1536 -- ./script.js', [toBinary('node'), js]);
  t('node --title app ./script.js', [toBinary('node'), js]);
  t('node --env-file .env ./script.js', [toBinary('node'), js]);
  t('node --conditions development ./script.js', [toBinary('node'), js]);
  t('node -C development -r ./require.js ./script.js', [toBinary('node'), js, req]);
  t('node -p 0 ./script.js', [toBinary('node')]);
  t('node -e "require(1)" ./script.js', [toBinary('node')]);
  t('node --run build ./script.js', [toBinary('node')]);
  t('node inspect ./script.js', [toBinary('node'), js]);
  t('node --test ./a.test.js ./b.test.js', [toBinary('node'), toEntryPath('./a.test.js', opt), toEntryPath('./b.test.js', opt)]);
});

test('getInputsFromScripts (node --test)', () => {
  t('node --test --test-reporter=reporter', [toBinary('node'), toModule('reporter')]);
  t('node --test --test-reporter=spec', [toBinary('node')]);
  t('node --test --test-reporter spec', [toBinary('node')]);
  t('node --test --test-reporter=tap-spec', [toBinary('node'), toModule('tap-spec')]);
  t('node --test-reporter dot --test-reporter ./reporter.js --test', [toBinary('node'), toModule('./reporter.js')]);
  t('node --test --test-reporter spec -- ./script.js', [toBinary('node'), js]);
  t('node --test-reporter ./reporter.js -- ./script.js', [toBinary('node'), js, toModule('./reporter.js')]);
});

test('getInputsFromScripts (node -r)', () => {
  t('node -r script.js', [toBinary('node'), toModule('script.js')]);
  t('node -r dotenv/config -- node ./script.js', [toBinary('node'), toEntryPath('node', opt), toModule('dotenv/config')]);
  t('node -r package/script', [toBinary('node'), toModule('package/script')]);
  t('node -r ./require.js ./script.js', [toBinary('node'), js, req]);
  t('node --require=pkg1 --require pkg2 script', [toBinary('node'), toEntryPath('script', opt), toModule('pkg1'), toModule('pkg2')]);
  t('node --import tsx ./main.ts', [toBinary('node'), toEntryPath('./main.ts', opt), toModule('tsx')]);
  t('node --import=tsx ./main.ts', [toBinary('node'), ts, toModule('tsx')]);
  t('node --loader ts-node/esm node_modules/pkg/bin/cli.js -c ./webpack.config.ts', [toBinary('node'), toEntryPath('node_modules/pkg/bin/cli.js', opt), toModule('ts-node/esm')]);
  t('node --experimental-loader ts-node/esm/transpile-only ./script.js', [toBinary('node'), js, toModule('ts-node/esm/transpile-only')]);
  t('node -r @scope/package/register ./dir', [toBinary('node'), toEntryPath('./dir', opt), toModule('@scope/package/register')]);
  t('node -r @scope/package/register ./dir/index', [toBinary('node'), toEntryPath('./dir/index', opt), toModule('@scope/package/register')]);
  t('node --inspect-brk -r pkg/register node_modules/.bin/exec --runInBand', [toBinary('node'), toBinary('exec'), toModule('pkg/register')]);
  t('node --experimental-vm-modules node_modules/.bin/jest --runInBand', [toBinary('node'), toBinary('jest')]);
  t('node --enable-source-maps --expose-gc node_modules/.bin/exec', [toBinary('node'), toBinary('exec')]);
  t('node --experimental-detect-module --experimental-json-modules node_modules/.bin/exec', [toBinary('node'), toBinary('exec')]);
  t('node --openssl-legacy-provider node_modules/.bin/exec', [toBinary('node'), toBinary('exec')]);
  t('node --require ./require.js --trace-warnings ./script.js', [toBinary('node'), js, req]);
  t('node --trace-deprecation ./script.js', [toBinary('node'), js]);
  t('node --watch --watch-preserve-output ./script.js', [toBinary('node'), js]);
  t('node --preserve-symlinks ./script.js', [toBinary('node'), js]);
  t('node --experimental-require-module ./script.js', [toBinary('node'), js]);
  t('node --experimental-sqlite ./script.js', [toBinary('node'), js]);
  t('node --experimental-wasm-modules ./script.js', [toBinary('node'), js]);
  t('node --experimental-test-coverage ./script.js', [toBinary('node'), js]);
  t('node --experimental-test-module-mocks ./script.js', [toBinary('node'), js]);
  t('node -r ts-node/register node_modules/.bin/jest', [toBinary('node'), toBinary('jest'), toModule('ts-node/register')]);
  t('node -r dotenv-flow/config ./node_modules/.bin/sanity-test codegen', [toBinary('node'), toBinary('sanity-test'), toModule('dotenv-flow/config')]);
});

test('getInputsFromScripts (tsx)', () => {
  t('tsx ./main.ts', [toBinary('tsx'), ts]);
  t('tsx watch ./main.ts', [toBinary('tsx'), ts]);
  t('tsx --test ./main.ts', [toBinary('tsx'), ts]);
  t('tsx --test --test-reporter spec -- ./main.ts', [toBinary('tsx'), ts]);
  t('tsx --tsconfig tsconfig.build.json --inspect ./main.ts', [toBinary('tsx'), ts]);
  t('node --loader tsx ./main.ts', [toBinary('node'), ts, toModule('tsx')]);
  t('tsx main', [toBinary('tsx'), toEntryPath('main', opt)]);
  t('tsx ./main.ts build', [toBinary('tsx'), ts]);
  t('tsx ./main.ts -r spec', [toBinary('tsx'), ts]);
  t('tsx -- ./main.ts', [toBinary('tsx'), ts]);
  t('tsx --tsconfig tsconfig.build.json -r ./require.js ./main.ts', [toBinary('tsx'), ts, req]);
  t('tsx ./main.ts watch', [toBinary('tsx'), ts]);
  t('tsx watch --include ./src ./main.ts', [toBinary('tsx'), ts]);
  t('tsx -e "console.log(1)" ./main.ts', [toBinary('tsx')]);
});

test('getInputsFromScripts (--require)', () => {
  t('program --loader tsx --test "test/*.spec.ts"', [toBinary('program')]);
  t('program --loader ldr --loader tsx --test "test/*.spec.ts"', [toBinary('program')]);
});

test('getInputsFromScripts (.bin)', () => {
  t('./node_modules/.bin/tsc --noEmit', [toBinary('tsc')]);
  t('node_modules/.bin/tsc --noEmit', [toBinary('tsc')]);
  t('$(npm bin)/tsc --noEmit', [toBinary('tsc')]);
  t('../../../scripts/node_modules/.bin/tsc --noEmit', []);
  t('./node_modules/.bin/custom-build-cli', [toBinary('custom-build-cli')], forwardedArgs);
  t('node_modules/.bin/custom-build-cli', [toBinary('custom-build-cli')], forwardedArgs);
  t('../../../scripts/node_modules/.bin/custom-build-cli', [], forwardedArgs);
  t('/opt/node_modules/.bin/custom-build-cli', [], forwardedArgs);
  t('scripts/check.sh', [], forwardedArgs);
});

test('getInputsFromScripts (dotenv)', () => {
  t('dotenv program', [toBinary('dotenv'), toBinary('program')]);
  t('dotenv -- program', [toBinary('dotenv'), toBinary('program')]);
  t('dotenv -e .env3 -v VARIABLE=somevalue -- program', [toBinary('dotenv'), toBinary('program')]);
  t('dotenv -e .env3 -v VARIABLE=somevalue program -- exit', [toBinary('dotenv'), toBinary('program')]);
  t('dotenv -- mvn exec:java -Dexec.args="-g -f"', [toBinary('dotenv'), toBinary('mvn')]);
  t('dotenv -- concurrently "npm ci"', [toBinary('dotenv'), toBinary('concurrently')]);
  t('dotenv -- concurrently "next dev" "prisma generate"', [toBinary('dotenv'), toBinary('concurrently'), toBinary('next'), toBinary('prisma')]);
  t(`dotenv -- concurrently 'echo "next dev"' "prisma generate"`, [toBinary('dotenv'), toBinary('concurrently'), toBinary('echo'), toBinary('prisma')]);
  t('dotenv-cli -e .env -- program', [toBinary('dotenv-cli'), toBinary('program')]);
  t('dotenv-cli -e .env -- tsx ./main.ts', [toBinary('dotenv-cli'), toBinary('tsx'), ts]);
  t('dotenv run -- tsx ./main.ts', [toBinary('dotenv'), toBinary('tsx'), ts]);
  t('dotenv run tsx ./main.ts', [toBinary('dotenv'), toBinary('tsx'), ts]);
  t('dotenv run -q --file .env.local,.env tsx ./main.ts', [toBinary('dotenv'), toBinary('tsx'), ts]);
  t('dotenv run -f .env --override --debug -- program', [toBinary('dotenv'), toBinary('program')]);
});

test('getInputsFromScripts (cross-env/env vars)', () => {
  t('cross-env program', [toBinary('cross-env'), toBinary('program')]);
  t('cross-env API_URL=https://example.test program', [toBinary('cross-env'), toBinary('program')]);
  t('cross-env program', [toBinary('cross-env')], forwardedArgs);
  t('cross-env NODE_ENV=production program', [toBinary('cross-env'), toBinary('program')]);
  t('cross-env NODE_ENV=production program subcommand', [toBinary('cross-env'), toBinary('program')]);
  t('cross-env NODE_OPTIONS=--max-size=3072 program subcommand', [toBinary('cross-env'), toBinary('program')]);
  t('cross-env NODE_OPTIONS="--loader pkg" knex', [toBinary('cross-env'), toBinary('knex'), toModule('pkg')]);
  t('NODE_ENV=production cross-env -- program --cache', [toBinary('cross-env'), toBinary('program')]);
  t("NODE_OPTIONS='--require pkg-a --require pkg-b' program", [toBinary('program'), toModule('pkg-a'), toModule('pkg-b')]);
  t("NODE_OPTIONS='--require pkg-a' npm run script", [toModule('pkg-a')]);
  t("NODE_OPTIONS='--import ./instrumentation.mjs' pnpm exec next dev", [toBinary('next'), toModule('./instrumentation.mjs')]);
  t("NODE_OPTIONS='--require pkg-a --require pkg-b' cross-env program", [toBinary('cross-env'), toBinary('program'), toModule('pkg-a'), toModule('pkg-b')]);
  t("NODE_OPTIONS='--require pkg-a' retry-cli program", [toBinary('retry-cli'), toBinary('program'), toModule('pkg-a')]);
  t('retry-cli --retries 3 node ./script.js', [toBinary('retry-cli'), toBinary('node'), js]);
  t('retry-cli --randomize node ./script.js', [toBinary('retry-cli'), toBinary('node'), js]);
  t("NODE_OPTIONS='--require pkg-a' cross-env NODE_OPTIONS='--require pkg-b' program", [toBinary('cross-env'), toBinary('program'), toModule('pkg-b'), toModule('pkg-a')]);
});

test('getInputsFromScripts (env)', () => {
  t("env 'NODE_OPTIONS=--require pkg' node ./script.js", [toBinary('env'), toBinary('node'), js, toModule('pkg')]);
  t('env NODE_ENV=production program', [toBinary('env'), toBinary('program')]);
  t('env GREETING="hello world" node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env GREETING="it\'s fine" node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env NODE_ENV=test node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env -u NO_COLOR node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env -i PATH=/usr/bin:/bin node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t("env -i PATH=$PATH NODE_OPTIONS='--require pkg' program", [toBinary('env'), toBinary('program'), toModule('pkg')]);
  t('env -i node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env -v node ./script.js', [toBinary('env'), toBinary('node'), js]);
  t('env $(cat .env | xargs) node ./script.js', [toBinary('env'), toBinary('node'), js, toBinary('cat'), toBinary('xargs')]);
  t('env -C dir node ./script.js', [toBinary('env')]);
  t('env -iC dir node ./script.js', [toBinary('env')]);
  t('env NODE_ENV=test node -C development ./script.js', [toBinary('env'), toBinary('node'), js]);
});

test('getInputsFromScripts (cross-env/node)', () => {
  t('cross-env NODE_ENV=production node -r pkg/config ./script.js', [toBinary('cross-env'), toBinary('node'), js, toModule('pkg/config')]);
  t('cross-env NODE_ENV=production node -r node_modules/pkg/cfg ./script.js', [toBinary('cross-env'), toBinary('node'), js, toModule('node_modules/pkg/cfg')]);
  t('cross-env NODE_ENV=production node -r esm ./script.js', [toBinary('cross-env'), toBinary('node'), js, toModule('esm')]);
});

test('getInputsFromScripts (cross-env-shell)', () => {
  t('cross-env-shell NODE_ENV=test node ./script.js', [toBinary('cross-env-shell'), toBinary('node'), js]);
  t('cross-env-shell NODE_ENV=test node ./script.js -- --import unused-dep', [toBinary('cross-env-shell'), toBinary('node'), js]);
  t('cross-env-shell NODE_ENV=test node -- ./script.js', [toBinary('cross-env-shell'), toBinary('node'), js]);
  t('cross-env-shell "node ./script.js"', [toBinary('cross-env-shell'), toBinary('node'), js]);
  t('cross-env-shell MESSAGE="two words" "node ./script.js && tsx ./main.ts"', [toBinary('cross-env-shell'), toBinary('node'), js, toBinary('tsx'), ts]);
  t('cross-env-shell NODE_OPTIONS="--require pkg" "node ./script.js"', [toBinary('cross-env-shell'), toBinary('node'), js, toModule('pkg')]);
  t('cross-env-shell "NODE_ENV=production" "node ./script.js"', [toBinary('cross-env-shell'), toBinary('node'), js]);
  t("cross-env-shell 'NODE_OPTIONS=--require pkg' node ./script.js", [toBinary('cross-env-shell'), toBinary('node'), js, toModule('pkg')]);
  t('cross-env-shell NODE_OPTIONS="-r esm" ANALYZE=true next build', [toBinary('cross-env-shell'), toBinary('next'), toModule('esm')]);
  t('cross-env "NODE_ENV=production" node ./script.js', [toBinary('cross-env'), toBinary('node'), js]);
  t("cross-env 'NODE_OPTIONS=--require pkg' node ./script.js", [toBinary('cross-env'), toBinary('node'), js, toModule('pkg')]);
});

test('getInputsFromScripts (nx)', () => {
  t('nx run myapp:build:production', [toBinary('nx')]);
  t('nx run-many -t build', [toBinary('nx')]);
  t('nx exec -- esbuild ./main.ts --outdir=build', [toBinary('nx'), toBinary('esbuild'), toEntry('./main.ts', { production: true })]);
});

test('getInputsFromScripts (npm)', () => {
  t('npm run script', []);
  t('npm run publish:latest -- --npm-tag=debug --no-push', []);
  t('npm exec -- vitest -c vitest.e2e.config.mts', [toBinary('vitest', opt), toConfig('vitest', 'vitest.e2e.config.mts')]);
  t('npm run program -- node script.js', [toBinary('node'), toEntryPath('script.js', opt)], pkgScripts);
  t('npm run program -- run --coverage.enabled', [], pkgScripts);
  t('npm run with-env -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('npm run with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('npm run-script with-env -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('npm rum with-env -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('npm start -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('npm start src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('npm test -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('npm t -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('npm start', [], lifecycle);
  t('npm stop -- src/main.ts', [], lifecycle);
});

test('getInputsFromScripts (npx)', () => {
  t('npx pkg', [toBinary('pkg', opt)]);
  t('npx prisma migrate reset --force', [toBinary('prisma', opt)]);
  t('npx @scope/pkg', [toDependency('@scope/pkg', opt)]);
  t('npx tsx watch main', [toBinary('tsx', opt), toEntryPath('main', opt)]);
  t('npx -y pkg', [toBinary('pkg', opt)]);
  t('npx --yes pkg', [toBinary('pkg', opt)]);
  t('npx -s pkg', [toBinary('pkg', opt)]);
  t('npx --prefer-offline pkg', [toBinary('pkg', opt)]);
  t('npx --color pkg', [toBinary('pkg', opt)]);
  t('npx --yes pkg@1.0.0', [toDependency('pkg', opt)]);
  t('npx --yes --package pkg@1.0.0 custom-build-cli', [toBinary('custom-build-cli', opt), toDependency('pkg', opt)]);
  t('npx --no pkg --edit ${1}', [toBinary('pkg')]);
  t('npx --no -- pkg --edit ${1}', [toBinary('pkg')]);
  t('npx pkg install --with-deps', [toBinary('pkg', opt)]);
  t('npx pkg migrate reset --force', [toBinary('pkg', opt)]);
  t('npx pkg@1.0.0 migrate reset --force', [toDependency('pkg', opt)]);
  t('npx @scope/cli migrate reset --force', [toDependency('@scope/cli', opt)]);
  t('npx -- pkg', [toBinary('pkg', opt)]);
  t('npx -- @scope/cli@1.0.0 migrate reset --force', [toDependency('@scope/cli', opt)]);
  t('npx retry-cli@0.6.0 -- curl --output /dev/null ', [toDependency('retry-cli', opt), toBinary('curl')]);
  t('npx --package pkg@0.6.0 -- curl --output /dev/null', [toBinary('curl', opt), toDependency('pkg', opt)]);
  t('npx --package @scope/pkg@0.6.0 --package pkg -- curl', [toBinary('curl', opt), toDependency('@scope/pkg', opt), toDependency('pkg', opt)]);
  t("npx --package=pkg -c 'curl --output /dev/null'", [toDependency('pkg', opt), toBinary('curl')]);
  t('npx concurrently -c "magenta,blue" "node a.js"', [toBinary('concurrently', opt), toBinary('node'), toEntryPath('a.js', opt)]);
  t('npx -q concurrently -c "magenta,blue" "node a.js"', [toBinary('concurrently', opt), toBinary('node'), toEntryPath('a.js', opt)]);
  t('npx license-checker --production --onlyAllow="0BSD;Apache-2.0;BSD-2-Clause;ISC;MIT;"', [toBinary('license-checker', opt)]);
  t('npx license-checker --excludePackages="pkg-a@1.0.0 pkg-b;pkg-c@2.0.0 pkg-d"', [toBinary('license-checker', opt)]);
  t('npx swagger-typescript-api -p http://localhost:3030/swagger.v1.json', [toBinary('swagger-typescript-api', opt)]);
  t('npx swagger-typescript-api -- -p http://localhost:3030/swagger.v1.json', [toBinary('swagger-typescript-api', opt)]);
  t('npx tsx main', [toBinary('tsx', opt), toEntryPath('main', opt)]);
  t('npx tsx ./main.ts build', [toBinary('tsx', opt), ts]);
  t('npx tsx ./main.ts -- build', [toBinary('tsx', opt), ts]);
  t('npx ./tools/release-cli', [toModule('./tools/release-cli', { ...opt, dir: cwd })]);
  t('npx --package=pnpm pnpm exec tsx ./main.ts', [toBinary('pnpm', opt), toDependency('pnpm', opt), toBinary('tsx'), ts]);
});

test('getInputsFromScripts (bun)', () => {
  t('bunx pkg', [toBinary('pkg', opt)]);
  t('bunx cowsay "Hello world!"', [toBinary('cowsay', opt)]);
  t('bunx my-cli --arg value', [toBinary('my-cli', opt)]);
  t('bunx --bun biome format --write', [toBinary('biome', opt)]);
  t('bunx --package @angular/cli ng new app', [toBinary('ng', opt), toDependency('@angular/cli', opt)]);
  t('bunx -p @angular/cli ng new app', [toBinary('ng', opt), toDependency('@angular/cli', opt)]);
  t('bun x pkg', [toBinary('bun'), toBinary('pkg', opt)]);
  t('bun ./main.ts', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt)]);
  t('bun run script.js', [toBinary('bun'), toEntryPath(join(cwd, 'script.js'), opt)]);
  t('bun run ./main', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt)]);
  t('bun run orval --config orval.config.ts', [toBinary('bun'), toBinary('orval', opt)]);
  t('bun run --cwd packages/knip watch', [toBinary('bun'), toBinary('watch', { optional: true, dir: join(cwd, 'packages/knip') })]);
  t('bun test', [toBinary('bun'), toEntry('**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}')]);
  t('bun --cwd packages/lib test', [toBinary('bun'), toEntry('**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}', { dir: join(cwd, 'packages/lib') })]);
  t('bun add zod', [toBinary('bun')]);
  t('bun check', [toBinary('bun')]);
  t('bun check -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })]);
  t('bun check -p packages/server', [toBinary('bun'), toConfig('typescript', 'packages/server/tsconfig.json', { dir: cwd })]);
  t('bun check -p .', [toBinary('bun'), toConfig('typescript', 'tsconfig.json', { dir: cwd })]);
  t('bun check --project tsconfig.test.json --noEmit', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })]);
  t('bun check --project=tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })]);
  t('bun --cwd packages/app check -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: join(cwd, 'packages/app') })]);
  t('bun check --cwd packages/app -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: join(cwd, 'packages/app') })]);
  t('bun check --cwd packages/app -p tests', [toBinary('bun'), toConfig('typescript', 'tests/tsconfig.json', { dir: join(cwd, 'packages/app') })]);
  t('bun check -p tsconfig.test.json --project=test/tsconfig.json', [toBinary('bun'), toConfig('typescript', 'test/tsconfig.json', { dir: cwd })]);
  t('bun check --no-script -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })], withCheck);
  t('bun check --no-script --cwd packages/app -p tests', [toBinary('bun'), toConfig('typescript', 'tests/tsconfig.json', { dir: join(cwd, 'packages/app') })], withCheck);
  t('bun --no-script check -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })], withCheck);
  t('bun check -p tsconfig.test.json', [toBinary('bun'), toConfig('typescript', 'tsconfig.test.json', { dir: cwd })], {
    ...withCheck,
    activeScript: { name: 'check', dir: cwd },
  });
  t('bun check -p tsconfig.test.json', [toBinary('bun'), toBinary('node')], {
    ...withCheck,
    activeScript: { name: 'lint', dir: cwd },
  });
  t('bun check --cwd packages/app -p tsconfig.test.json', [toBinary('bun'), toBinary('node'), toEntryPath('./script.js', opt)], {
    cwd,
    manifest: createManifest({ scripts: { check: 'node ./script.js' } }),
  });
  t('bun dedupe', [toBinary('bun')]);
  t('bun fmt', [toBinary('bun')]);
  t('bun fmt --check .', [toBinary('bun')]);
  t('bun install', [toBinary('bun')]);
  t('bun lint', [toBinary('bun')]);
  t('bun lint --no-script --fix', [toBinary('bun')]);
  t('bun remove webpack', [toBinary('bun')]);
  t('bun update lodash', [toBinary('bun')]);
  t('bun with-env src/main.ts', [toBinary('bun'), toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('bun run with-env src/main.ts', [toBinary('bun'), toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('bun link', [toBinary('bun')]);
  t('bun unlink', [toBinary('bun')]);
  t('bun pm cache', [toBinary('bun')]);
  t('bun audit', [toBinary('bun')]);
  t('bun outdated', [toBinary('bun')]);
  t('bun init', [toBinary('bun')]);
  t('bun create next-app', [toBinary('bun')]);
  t('bun upgrade', [toBinary('bun')]);
  const page = { dir: cwd, production: true, allowIncludeExports: true };
  t('bun build ./index.ts --outdir ./dist', [toBinary('bun'), toEntry('./index.ts', page)]);
  t('bun build src/index.ts src/walker/index.ts --outdir=build', [toBinary('bun'), toEntry('src/index.ts', page), toEntry('src/walker/index.ts', page)]);
  t('bun build ./src/**/*.ts --outdir ./dist --target bun', [toBinary('bun'), toEntry('./src/**/*.ts', page)]);
  t('bun build --compile src/cli.ts --outfile bin/cli', [toBinary('bun'), toEntry('src/cli.ts', page)]);
  t('bun build --compile --minify --sourcemap --bytecode ./index.ts --outfile dist/cli', [toBinary('bun'), toEntry('./index.ts', page)]);
  t('bun build --compile --minify --sourcemap ./src/index.ts --outfile ./dist/cli', [toBinary('bun'), toEntry('./src/index.ts', page)]);
  t('bun build --compile --target bun-linux-x64 --external sharp ./src/main.ts', [toBinary('bun'), toEntry('./src/main.ts', page)]);
  t('bun build --development ./index.ts --outdir dist', [toBinary('bun'), toEntry('./index.ts', page)]);
  t('bun build --splitting ./index.ts --outdir dist', [toBinary('bun'), toEntry('./index.ts', page)]);
  t('bun --cwd packages/lib build ./index.ts', [toBinary('bun'), toEntry('./index.ts', { ...page, dir: join(cwd, 'packages/lib') })]);
  t('bun build ./index.html ./pages/*.html --outdir ./dist', [toBinary('bun'), toEntry('./index.html', page), toEntry('./pages/*.html', page), toAlias('/*', ['./*'], { dir: cwd })]);
  t('bun build --minify ./index.html', [toBinary('bun'), toEntry('./index.html', page), toAlias('/*', ['./*'], { dir: cwd })]);
  t('bun build ./server.ts --outfile ./dist/index.html', [toBinary('bun'), toEntry('./server.ts', page)]);
  t('bun patch zod', [toBinary('bun')]);
  t('bun why elysia', [toBinary('bun')]);
  t('bun info tailwindcss', [toBinary('bun')]);
  t('bun publish --access public', [toBinary('bun')]);
  t('bun publish --access public --tag latest', [toBinary('bun')]);
  t('bun repl', [toBinary('bun')]);
  t('bun exec ./script.sh', [toBinary('bun')]);
  t('bun feedback', [toBinary('bun')]);
  t('bun ci', [toBinary('bun')]);
  t('bun --bun custom-tool build --require ./missing.cjs', [toBinary('bun'), toBinary('custom-tool')], withBuild);
  t('bun build ./scripts/cron.ts', [toBinary('bun'), toEntry('./scripts/cron.ts', page)], withBuild);
  t('bun test src', [toBinary('bun'), toEntry('**/*src*{/**/*,}{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}')], lifecycle);
  t('bun run build ./scripts/cron.ts', [toBinary('bun'), toBinary('node'), toEntryPath('./scripts/cron.ts', opt)], withBuild);
  t('bun check ./scripts/cron.ts', [toBinary('bun'), toBinary('node'), toEntryPath('./scripts/cron.ts', opt)], withCheck);
  t('bun -b custom-tool build --require ./missing.cjs', [toBinary('bun'), toBinary('custom-tool')], withBuild);
  t('bun --bun custom-tool serve', [toBinary('bun'), toBinary('custom-tool')]);
  t('bun --bun vite build', [toBinary('bun'), toBinary('vite')]);
  t('bun run --bun vite build', [toBinary('bun'), toBinary('vite', opt)]);
  t('bun --bun x vite', [toBinary('bun'), toBinary('vite', opt)]);
  t('bun --hot ./server.ts', [toBinary('bun'), toEntryPath(join(cwd, 'server.ts'), opt)]);
  t('bun --watch ./server.ts', [toBinary('bun'), toEntryPath(join(cwd, 'server.ts'), opt)]);
  t('bun run --watch ./server.ts', [toBinary('bun'), toEntryPath(join(cwd, 'server.ts'), opt)]);
  t('bun --smol ./server.ts', [toBinary('bun'), toEntryPath(join(cwd, 'server.ts'), opt)]);
  t('bun --if-present ./server.ts', [toBinary('bun'), toEntryPath(join(cwd, 'server.ts'), opt)]);
  t('bun --silent custom-tool build', [toBinary('bun'), toBinary('custom-tool')]);
  t('bun --preload ./require.js custom-tool build', [toBinary('bun'), toBinary('custom-tool')]);
  t('bun --preload tsx tsx ./main.ts', [toBinary('bun'), toBinary('tsx'), ts]);
  t('bun --preload=./require.js test', [toBinary('bun'), toEntry('**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}'), req]);
  t('bun --cwd=packages/lib -r=./require.js test', [toBinary('bun'), toEntry('**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}', { dir: join(cwd, 'packages/lib') }), toModule('./require.js', { dir: join(cwd, 'packages/lib') })]);
  t('bun test -r ./require.js', [toBinary('bun'), toEntry('**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}'), req]);
  t('bun --preload ./require.js ./main.ts', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt), req]);
  t('bun --require ./require.js run ./main.ts', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt), req]);
  t('bun run --import ./require.js ./main.ts', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt), req]);
  t('bun --cwd dir --preload ./require.js index.js', [toBinary('bun'), toEntryPath(join(cwd, 'dir/index.js'), opt), toModule('./require.js', { dir: join(cwd, 'dir') })]);
  t('bun ./main.ts --preload ./require.js', [toBinary('bun'), toEntryPath(join(cwd, 'main.ts'), opt)]);
});

test('getInputsFromScripts (bun --cwd)', () => {
  const dir = join(cwd, 'packages/x');
  const main = toEntryPath('./main.ts', { ...opt, dir });
  t('bun --cwd packages/db drizzle-kit generate', [toBinary('bun'), toBinary('drizzle-kit', { dir: join(cwd, 'packages/db') })]);
  t('bun --cwd=packages/x tsx ./main.ts --cwd sub', [toBinary('bun'), toBinary('tsx', { dir }), main]);
  t('bun custom-tool --cwd packages/x build', [toBinary('bun'), toBinary('custom-tool')]);
  t('bun run custom-tool --cwd packages/x', [toBinary('bun'), toBinary('custom-tool', opt)]);
  const app = createManifest({ scripts: { dev: 'node --import tsx' } });
  const getManifest = (path: string) => (path === dir ? app : undefined);
  const dev = [toBinary('bun'), toBinary('node', { dir }), main, toModule('tsx', { dir })];
  t('bun --cwd packages/x dev', [toBinary('bun')], { getManifest });
  t('bun --cwd packages/x dev ./main.ts', dev, { getManifest });
  t('bun run --cwd packages/x dev ./main.ts', dev, { getManifest, manifest: createManifest({ scripts: { dev: 'vite' } }) });
  const index = toEntryPath(join(cwd, 'dir/index.js'), { ...opt, dir: join(cwd, 'dir') });
  const site = createManifest({ scripts: { start: 'bun serve', serve: 'bun index.js' } });
  t('bun --cwd dir start --port 3000', [toBinary('bun'), toBinary('bun', { dir: join(cwd, 'dir') }), toBinary('bun', { dir: join(cwd, 'dir') }), index], { getManifest: () => site });
  t('bun --cwd dir dotenv -- bun index.js', [toBinary('bun'), toBinary('dotenv', { dir: join(cwd, 'dir') }), toBinary('bun', { dir: join(cwd, 'dir') }), index]);
});

test('getInputsFromScripts (nub)', () => {
  t('nubx eslint . --fix', [toBinary('eslint', opt)]);
  t('nubx cowsay@1.5.0', [toDependency('cowsay', opt)]);
  t('nub ./main.ts', [toBinary('nub'), toBinary('node'), toEntryPath('./main.ts', opt)]);
  t('nub --watch ./main.ts', [toBinary('nub'), toBinary('node'), toEntryPath('./main.ts', opt)]);
  t('nub --inspect ./main.ts', [toBinary('nub'), toBinary('node'), toEntryPath('./main.ts', opt)]);
  t('nub --import tsx ./main.ts', [toBinary('nub'), toBinary('node'), toEntryPath('./main.ts', opt), toModule('tsx')]);
  t('nub --test --test-reporter=custom-reporter', [toBinary('nub'), toBinary('node'), toModule('custom-reporter')]);
  t('nub watch ./main.ts', [toBinary('nub'), toEntryPath(join(cwd, 'main.ts'), opt)]);
  t('nub run ./main', [toBinary('nub'), toEntryPath(join(cwd, 'main.ts'), opt)]);
  t('nub run program', [toBinary('nub')], pkgScripts);
  t('nub -r build', [toBinary('nub')]);
  t('nub --filter pkg build', [toBinary('nub')]);
  t('nub install', [toBinary('nub')]);
  t('nub install --frozen-lockfile', [toBinary('nub')]);
  t('nub ci', [toBinary('nub')]);
  t('nub add -E -D react', [toBinary('nub')]);
  t('nub remove webpack', [toBinary('nub')]);
  t('nub approve-builds', [toBinary('nub')]);
  t('nub node install 26', [toBinary('nub')]);
  t('nub dlx eslint', [toBinary('nub'), toBinary('eslint', opt)]);
  t('nub exec eslint', [toBinary('nub'), toBinary('eslint', opt)]);
});

test('getInputsFromScripts (vp)', () => {
  t('vp exec node tooling/ciReuse/prove-reuse.ts', [toBinary('vp'), toBinary('node'), toEntryPath('tooling/ciReuse/prove-reuse.ts', opt)]);
  t('vp exec -- tsc --noEmit', [toBinary('vp'), toBinary('tsc')]);
  t('vp exec --filter app -- tsc', [toBinary('vp')]);
  t('vp exec -r --parallel custom-build-cli', [toBinary('vp'), toBinary('custom-build-cli')]);
  t('vp exec -c "cat package.json | jq -r .name"', [toBinary('vp'), toBinary('cat'), toBinary('jq')]);
  t('vp exec program --onlyAllow="0BSD;MIT" --report="summary out"', [toBinary('vp'), toBinary('program')]);
  t('vp exec node "./my dir/script.js"', [toBinary('vp'), toBinary('node'), toEntryPath('./my dir/script.js', opt)]);
  t('vp exec "./my dir/script.js"', [toBinary('vp'), toEntry('./my dir/script.js')]);
  t('vp exec', [toBinary('vp')]);
  const app = { dir: join(cwd, 'packages/app') };
  t('vp -C packages/app exec node ./scripts/task.mjs', [toBinary('vp'), toBinary('node', app), toEntryPath('./scripts/task.mjs', { ...opt, ...app })]);
  t('vp -C=packages/app exec node ./scripts/task.mjs', [toBinary('vp'), toBinary('node', app), toEntryPath('./scripts/task.mjs', { ...opt, ...app })]);
  t('vp exec vitest --filter smoke', [toBinary('vp'), toBinary('vitest')]);
  t(`vp -C ${app.dir} exec node ./scripts/task.mjs`, [toBinary('vp'), toBinary('node', app), toEntryPath('./scripts/task.mjs', { ...opt, ...app })]);
  t('vp -Cpackages/app exec node ./scripts/task.mjs', [toBinary('vp'), toBinary('node', app), toEntryPath('./scripts/task.mjs', { ...opt, ...app })]);
  t(`vp -C${app.dir} exec node ./scripts/task.mjs`, [toBinary('vp'), toBinary('node', app), toEntryPath('./scripts/task.mjs', { ...opt, ...app })]);
  t('vp exec -w node ./script.js', [toBinary('vp'), toBinary('node', { dir: cwd }), toEntryPath('./script.js', { ...opt, dir: cwd })], { cwd: app.dir });
  t('vp exec -c "node ./script.js" --flag', [toBinary('vp'), toBinary('node'), js]);
  t('vp exec -t node ./script.js', [toBinary('vp'), toBinary('node'), js]);
  t('vp -C packages/other exec --workspace-root node ./script.js', [toBinary('vp'), toBinary('node', { dir: cwd }), toEntryPath('./script.js', { ...opt, dir: cwd })], { cwd: app.dir });
  t('vp build', [toBinary('vp')], withBuild);
  t('vp test', [toBinary('vp')], lifecycle);
  t('vp check', [toBinary('vp')]);
  t('vp run build', [toBinary('vp')], withBuild);
  t('vp install --frozen-lockfile', [toBinary('vp')]);
  const packEntry = { production: true, allowIncludeExports: true };
  t('vp pack', [toBinary('vp')]);
  t('vp pack src/index.ts', [toBinary('vp'), toEntry('src/index.ts', packEntry)]);
  t('vp pack --entry src/cli.ts --deps.neverBundle react --publint --attw', [toBinary('vp'), toEntry('src/cli.ts', packEntry), toDependency('react', opt), toDependency('publint', opt), toDependency('@arethetypeswrong/core', opt)]);
  t('vp pack --sourcemap inline src/index.ts', [toBinary('vp'), toEntry('src/index.ts', packEntry)]);
  t('vp pack --watch src', [toBinary('vp')]);
  t('vp pack --config custom.ts', [toBinary('vp')]);
  t('vp --filter app pack src/index.ts', [toBinary('vp')]);
  t('vp test -c vitest.e2e.config.ts --coverage', [toBinary('vp'), toConfig('vitest', 'vitest.e2e.config.ts'), toDependency('@vitest/coverage-v8', opt)]);
  t('vp dev --config vite.demo.config.ts', [toBinary('vp'), toConfig('vite', 'vite.demo.config.ts')]);
  t('vp build --ssr src/entry-server.ts', [toBinary('vp'), toEntryPath('src/entry-server.ts', { dir: cwd, production: true })]);
  t('vp preview -c vite.demo.config.ts', [toBinary('vp'), toConfig('vite', 'vite.demo.config.ts')]);
  t('vp fmt -c oxfmt.sdk.config.ts .', [toBinary('vp'), toConfig('oxfmt', 'oxfmt.sdk.config.ts')]);
  t('vp lint -c oxlint.sdk.config.ts ./src', [toBinary('vp'), toConfig('oxlint', 'oxlint.sdk.config.ts')]);
  t('vp -C packages/app build --config vite.demo.config.ts', [toBinary('vp')]);
});

test('getInputsFromScripts (pnpm)', () => {
  t('pnpm exec program', [toBinary('program')]);
  t('pnpm exec -- custom-build-cli', [toBinary('custom-build-cli')]);
  t('pnpm --dir exec exec custom-build-cli', [toBinary('custom-build-cli', { dir: join(cwd, 'exec') })]);
  t('pnpm --dir exec exec -- custom-build-cli', [toBinary('custom-build-cli', { dir: join(cwd, 'exec') })]);
  t('pnpm exec custom-build-cli -- node script.js', [toBinary('custom-build-cli')]);
  t('pnpm exec -- custom-build-cli -- node script.js', [toBinary('custom-build-cli')]);
  t('pnpm exec node --import tsx ./main.ts', [toBinary('node'), ts, toModule('tsx')]);
  t('pnpm exec node ./script.js -- --import tsx', [toBinary('node'), js]);
  t('pnpm exec program --onlyAllow="0BSD;MIT" --report="summary out"', [toBinary('program')]);
  t('pnpm exec -- vitest -c vitest.unit.config.mts', [toBinary('vitest'), toConfig('vitest', 'vitest.unit.config.mts')]);
  t('pnpm run program', []);
  t('pnpm program', [toBinary('program')]);
  t('pnpm tsx ./main.ts', [toBinary('tsx'), ts]);
  t('pnpm --silent node ./script.js', [toBinary('node'), js]);
  t('pnpm node ./script.js -- --import tsx', [toBinary('node'), js]);
  t('pnpm vitest -c vitest.unit.config.mts', [toBinary('vitest'), toConfig('vitest', 'vitest.unit.config.mts')]);
  const tools = { dir: join(cwd, 'tools') };
  t('pnpm --dir=tools node ./script.js', [toBinary('node', tools), toEntryPath('./script.js', { ...opt, ...tools })]);
  t('pnpm -C tools node ./script.js', [toBinary('node', tools), toEntryPath('./script.js', { ...opt, ...tools })]);
  t('pnpm node ./script.js --dir output', [toBinary('node'), js]);
  t('pnpm --dir tools node ./script.js --dir output', [toBinary('node', tools), toEntryPath('./script.js', { ...opt, ...tools })]);
  t('pnpm -C tools exec node ./script.js', [toBinary('node', tools), toEntryPath('./script.js', { ...opt, ...tools })]);
  const app = { cwd: join(cwd, 'packages/app') };
  const root = { dir: cwd };
  const rootTs = [toBinary('tsx', root), toEntryPath('./main.ts', { ...opt, ...root })];
  t('pnpm -w exec tsx ./main.ts', rootTs, app);
  t('pnpm --workspace-root exec tsx ./main.ts', rootTs, app);
  t('pnpm -w tsx ./main.ts', rootTs, app);
  t('pnpm -C tools -w exec tsx ./main.ts', rootTs, app);
  t('pnpm vitest -w', [toBinary('vitest')]);
  const rootScripts = createManifest({ scripts: { gen: 'pnpm build', build: 'node', format: 'prettier --write .' } });
  const appScripts = createManifest({ scripts: { gen: 'tsx' } });
  const fromRoot = { ...app, manifest: appScripts, getManifest: (dir: string) => (dir === cwd ? rootScripts : dir === app.cwd ? appScripts : undefined) };
  const rootJs = [toBinary('node', root), toEntryPath('./script.js', { ...opt, ...root })];
  t('pnpm -w run format', [], fromRoot);
  t('pnpm -w format --check', [toBinary('prettier', root)], fromRoot);
  t('pnpm -w run gen ./script.js', rootJs, fromRoot);
  t('pnpm run gen ./script.js', [toBinary('tsx', { dir: app.cwd }), toEntryPath('./script.js', opt)], fromRoot);
  const toolsScripts = createManifest({ scripts: { gen: 'node', format: 'prettier --write .' } });
  const fromTools = { cwd, manifest: createManifest({ scripts: { format: 'biome format' } }), getManifest: (dir: string) => (dir === tools.dir ? toolsScripts : undefined) };
  t('pnpm --dir tools gen', [], fromTools);
  t('pnpm -C tools format --check', [toBinary('prettier', tools)], fromTools);
  t('pnpm --dir=tools run gen ./script.js', [toBinary('node', tools), toEntryPath('./script.js', { ...opt, ...tools })], fromTools);
  t('pnpm vitest --filter smoke', [toBinary('vitest')]);
  t('pnpm list --filter app', [], { cwd, manifest: createManifest({ scripts: { list: 'node ./tools/list.js' } }) });
  t('pnpm run program', [], pkgScripts);
  t('pnpm program', [], pkgScripts);
  t('pnpm dlx pkg', [toDependency('pkg', opt)]);
  t('pnpm dlx pkg@catalog:', [toDependency('pkg', opt), toCatalog('pkg', 'default')]);
  t("pnpm dlx --silent '@scope/pkg@catalog:tools'", [toDependency('@scope/pkg', opt), toCatalog('@scope/pkg', 'tools')]);
  t('echo "pnpm dlx pkg@catalog:"', [toBinary('echo')]);
  t('pnpm --package=pkg-a dlx pkg', [toDependency('pkg', opt), toDependency('pkg-a', opt)]);
  t('pnpm --package=helper@catalog:tools dlx pkg@catalog:', [toDependency('pkg', opt), toCatalog('pkg', 'default'), toDependency('helper', opt), toCatalog('helper', 'tools')]);
  t('pnpm --recursive --parallel test -- --sequence.seed=1700316221712', []);
  t('pnpm program script.js', [], pkgScripts);
  t('pnpm --silent program script.js', [], pkgScripts);
  t('pnpm --silent run program script.js', [], pkgScripts);
  t('pnpm with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm run with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm run with-env src/main.ts --filter app', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm with-env src/main.ts --filter app', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm run --filter app with-env src/main.ts', [], withEnv);
  t('pnpm run-script with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm t src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('pnpm tst -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], lifecycle);
  t('pnpm with-env -- src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('pnpm with-env', [], withEnv);
  t('pnpm loop src/main.ts', [], withEnv);
  t(`pnpm --filter="[$(git rev-parse HEAD~1)]" exec pnpm pack`, [toBinary('git')]);
  t('pnpm --filter=[$(git rev-parse HEAD~1)] exec pnpm pack', [toBinary('git')]);
  t('pnpm --filter docs typedoc:check', []);
  t('pnpm -r --filter=docs --filter=flarp exec program', [toBinary('program')]);
  t('pnpm program -- node script.js', [toBinary('node'), toEntryPath('script.js', opt)], pkgScripts);
  t('pnpm write:report', []);
  t('pnpm perf:test:ci', []);
  t('pnpm clean', []);
  t('pnpm purge', []);
  t('pnpm ci', []);
  t('pnpm ic', []);
  t('pnpm clean-install', []);
  t('pnpm install-clean', []);
  t('pnpm pm install', [], { cwd, manifest: toManifest(['install']) });
  t('pnpm pm clean', [], { cwd, manifest: toManifest(['clean']) });
  t('pnpm with 10 install', []);
  t('pnpm runtime set node 22 -g', []);
  t('pnpm rt set node lts -g', []);
  t('pnpm sbom --sbom-format cyclonedx', []);
  t('pnpm stage publish', []);
  t('pnpm pack-app --entry dist/index.cjs --target linux-x64', []);
  t('pnpm peers check', []);
  t('pnpm ping --registry https://registry.npmjs.org', []);
  t('pnpm docs lodash', []);
  t('pnpm home lodash', []);
  t('pnpm la', []);
  t('pnpm ll', []);
  t('pnpm info knip', []);
  t('pnpm view knip version', []);
  t('pnpm create vite my-app', []);
  t('pnpm login --registry https://registry.npmjs.org', []);
  t('pnpm logout', []);
  t('pnpm token list', []);
  t('pnpm change check', []);
  t('pnpm dist-tag add pkg@1.0.0 next', []);
  t('pnpm deprecate pkg@1.0.0 "Use v2"', []);
  t('pnpm undeprecate pkg@1.0.0', []);
  t('pnpm recursive run program', [], pkgScripts);
  t('pnpm multi run program', [], pkgScripts);
  t('pnpm m run program', [], pkgScripts);
});

test('getInputsFromScripts (pnpm exec child options)', () => {
  t('pnpm exec custom-build-cli --filter other-workspace', [toBinary('custom-build-cli')]);
  t('pnpm --filter other-workspace exec custom-build-cli --recursive', []);
  t('pnpm --filter other-workspace --recursive exec custom-build-cli', [toBinary('custom-build-cli')]);
});

test('getInputsFromScripts (pnpx/pnpm dlx)', () => {
  t('pnpx pkg', [toDependency('pkg', opt)]);
  t('pnpx tsx ./main.ts', [toDependency('tsx', opt), ts]);
  t('pnpx tsx@catalog: ./main.ts', [toDependency('tsx', opt), toCatalog('tsx', 'default'), ts]);
  t('pnpm dlx @biomejs/biome check .', [toDependency('@biomejs/biome', opt)]);
  t('pnpm -w dlx tsx ./main.ts', [toDependency('tsx', opt), ts]);
  t('pnpx tsx ./main.ts --dir output', [toDependency('tsx', opt), ts]);
  t('pnpx tsx ./main.ts -C output', [toDependency('tsx', opt), ts]);
  t('pnpx node ./script.js -- --import unused-dep', [toDependency('node', opt), js]);
  t('pnpx --package=pnpm pnpm exec tsx ./main.ts', [toDependency('pnpm', opt), toDependency('pnpm', opt), toBinary('tsx'), ts]);
  t('pnpx prisma generate --schema=./prisma/schema.prisma', [toDependency('prisma', opt), toEntryPath('./prisma/schema.prisma', { dir: cwd })]);
  t('pnpm dlx --package tsx tsx ./main.ts', [toDependency('tsx', opt), toDependency('tsx', opt), ts]);
  t('pnpm -C sub dlx tsx ./main.ts', [toDependency('tsx', opt)]);
  t('pnpm dlx dotenv-cli -e .env -- pnpm dlx prisma migrate deploy', [toDependency('dotenv-cli', opt), toDependency('prisma', opt)]);
  const inputs = [toDependency('cowsay', opt), toDependency('lolcatjs', opt), toBinary('echo'), toBinary('cowsay'), toBinary('lolcatjs')];
  t('pnpx --package cowsay --package lolcatjs -c \'echo "hi pnpm" | cowsay | lolcatjs\'', inputs);
  t('pnpm --package cowsay --package lolcatjs -c dlx \'echo "hi pnpm" | cowsay | lolcatjs\'', inputs);
  t('pnpm --recursive --parallel exec program', [toBinary('program')]);
  t('pnpm --recursive --parallel exec program', [toBinary('program')], { manifest: toManifest(['program']) });
});

test('getInputsFromScripts (pn/pnx aliases)', () => {
  t('pn exec program', [toBinary('program')]);
  t('pn dlx pkg', [toDependency('pkg', opt)]);
  t('pnx pkg', [toDependency('pkg', opt)]);
  t('pn program', [toBinary('program')]);
  t('pn program', [], pkgScripts);
  t('pn run program', [], pkgScripts);
  t('pn program -- node script.js', [toBinary('node'), toEntryPath('script.js', opt)], pkgScripts);
  t('pn run program -- node script.js', [toBinary('node'), toEntryPath('script.js', opt)], pkgScripts);
  t('pn exec program -- node script.js', [toBinary('program')]);
  const dlxInputs = [toDependency('cowsay', opt), toDependency('lolcatjs', opt), toBinary('echo'), toBinary('cowsay'), toBinary('lolcatjs')];
  t('pnx --package cowsay --package lolcatjs -c \'echo "hi" | cowsay | lolcatjs\'', dlxInputs);
  t('pn --package cowsay --package lolcatjs -c dlx \'echo "hi" | cowsay | lolcatjs\'', dlxInputs);
});

test('getInputsFromScripts (yarn)', () => {
  t('yarn exec program', [toBinary('program')]);
  t('yarn run program', [toBinary('program', opt)]);
  t('yarn program', [toBinary('program')]);
  t('yarn program --onlyAllow="0BSD;MIT" --report="summary out"', [toBinary('program')]);
  t('yarn run program', [], pkgScripts);
  t('yarn program', [], pkgScripts);
  t('yarn node ./script.js', [toBinary('node'), js]);
  t('yarn node -r ./require.js ./script.js', [toBinary('node'), js, req]);
  t('yarn node --import tsx ./main.ts', [toBinary('node'), ts, toModule('tsx')]);
  t('yarn node --enable-source-maps ./script.js', [toBinary('node'), js]);
  t('yarn --mode skip-build', []);
  t('yarn --silent program', [toBinary('program')]);
  t('yarn -s run program', [toBinary('program', opt)]);
  t('yarn --silent run program', [], pkgScripts);
  const app = { cwd: join(cwd, 'packages/app') };
  const root = { optional: true, dir: cwd };
  t('yarn run --top-level oxlint --type-aware src', [toBinary('oxlint', root), toDependency('tsrs', { optional: true })], app);
  t('yarn run -T oxfmt --check', [toBinary('oxfmt', root)], app);
  t('yarn run -T -B tsc --noEmit', [toBinary('tsc', root)], app);
  t('yarn run ts-node -T index.ts', [toBinary('ts-node', { optional: true, dir: app.cwd }), toEntryPath('index.ts', opt)], app);
  t('yarn ts-node -T index.ts', [toBinary('ts-node', { dir: app.cwd }), toEntryPath('index.ts', opt)], app);
  t('yarn run -T tsc -p tsconfig.build.json', [toBinary('tsc', root), toConfig('typescript', 'tsconfig.build.json', { dir: app.cwd })], app);
  const programIn = (bin: string) => createManifest({ scripts: { program: bin } });
  const child = { ...app, manifest: programIn('child-bin'), getManifest: (dir: string) => (dir === cwd ? programIn('root-bin') : dir === app.cwd ? programIn('child-bin') : undefined) };
  t('yarn run -T program --flag', [toBinary('root-bin')], child);
  t('yarn run program --flag', [toBinary('child-bin')], child);
  t('yarn run -B program', [toBinary('program', opt)], pkgScripts);
  t('yarn run --binaries-only program', [toBinary('program', opt)], pkgScripts);
  t('yarn run program -B', [], pkgScripts);
  t('yarn run --inspect-brk vitest --runInBand', [toBinary('vitest', opt)]);
  t('yarn run --inspect webpack', [toBinary('webpack', opt), toDependency('webpack-cli')]);
  const dir = join(cwd, 'components');
  t('yarn --cwd components vitest -c vitest.components.config.ts', [toBinary('vitest', { dir }), toConfig('vitest', 'vitest.components.config.ts', { dir })]);
  t('yarn --cwd components run vitest -c vitest.components.config.ts', [toBinary('vitest', { optional: true, dir }), toConfig('vitest', 'vitest.components.config.ts', { dir })]);
  t('yarn program -- node script.js', [toBinary('node'), toEntryPath('script.js', opt)], pkgScripts);
  t('yarn with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  t('yarn run with-env src/main.ts', [toBinary('node'), toEntryPath('src/main.ts', opt), toModule('tsx')], withEnv);
  const localScript = createManifest({ scripts: { lint: './scripts/lint.sh' } });
  const fromSubdir = {
    cwd: join(cwd, 'scripts'),
    containingFilePath: join(cwd, 'scripts/run.ts'),
    manifestDir: cwd,
    manifest: localScript,
  };
  t('yarn lint --fix', [toEntry('./scripts/lint.sh', { dir: cwd })], fromSubdir);
  t('yarn lint --fix', [toEntry('./scripts/lint.sh')], { cwd, manifest: localScript });
});

test('getInputsFromScripts (yarn dlx)', () => {
  t('yarn dlx pkg', [toBinary('pkg', opt)]);
  t('yarn dlx -p typescript -p ts-node ts-node -T -e "console.log(\'hello!\')"', [toDependency('typescript', opt), toDependency('ts-node', opt), toBinary('ts-node', opt)]);
  t('yarn dlx -p ts-node ts-node ./main.ts', [toDependency('ts-node', opt), toBinary('ts-node', opt), ts]);
  t('yarn --package=pkg-a -p pkg-b dlx pkg', [toDependency('pkg-a', opt), toDependency('pkg-b', opt), toBinary('pkg', opt)]);
});

test('getInputsFromScripts (rollup)', () => {
  t('rollup --watch --watch.onEnd="node ./script.js"', [toBinary('rollup'), toBinary('node'), js]);
  t('rollup -p ./require.js', [toBinary('rollup'), req]);
  t('rollup --plugin @rollup/plugin-node-resolve', [toBinary('rollup'), toModule('@rollup/plugin-node-resolve')]);
  t('rollup --configPlugin @rollup/plugin-typescript', [toBinary('rollup'), toModule('@rollup/plugin-typescript')]);
  const rollupPlugins = {
    cwd,
    manifest: createManifest({
      devDependencies: { '@rollup/plugin-typescript': '*', 'rollup-plugin-typescript': '*', '@rollup/plugin-node-resolve': '*', 'rollup-plugin-esbuild': '*', esbuild: '*', typescript: '*' },
    }),
  };
  t('rollup --configPlugin typescript', [toBinary('rollup'), toModule('@rollup/plugin-typescript')], rollupPlugins);
  t('rollup --configPlugin esbuild', [toBinary('rollup'), toModule('rollup-plugin-esbuild')], rollupPlugins);
  t('rollup -p node-resolve,commonjs', [toBinary('rollup'), toModule('@rollup/plugin-node-resolve'), toModule('@rollup/plugin-commonjs')], rollupPlugins);
  t('rollup -p "node-resolve={browser:true}"', [toBinary('rollup'), toModule('@rollup/plugin-node-resolve')], rollupPlugins);
  t('rollup -p node-resolve -p esbuild', [toBinary('rollup'), toModule('@rollup/plugin-node-resolve'), toModule('rollup-plugin-esbuild')], rollupPlugins);
  t('rollup -p "{transform(c){return c}}"', [toBinary('rollup')], rollupPlugins);
  t('rollup -p', [toBinary('rollup')]);
  t('rollup --config', [toBinary('rollup')]);
  t('rollup --config --watch', [toBinary('rollup')]);
  t('rollup --config rollup.custom.config.js', [toBinary('rollup'), toConfig('rollup', 'rollup.custom.config.js')]);
  t('rollup -c', [toBinary('rollup')]);
  t('rollup -c -w', [toBinary('rollup')]);
  t('rollup -cw', [toBinary('rollup')]);
  t('rollup -c rollup.custom.config.js', [toBinary('rollup'), toConfig('rollup', 'rollup.custom.config.js')]);
});

test('getInputsFromScripts (remark)', () => {
  const remarkPlugins = {
    cwd,
    manifest: createManifest({ devDependencies: { 'remark-cli': '*', 'remark-toc': '*', 'remark-validate-links': '*', toc: '*' } }),
  };
  t('remark . --use remark-preset-lint-recommended -u toc', [toBinary('remark'), toDependency('remark-preset-lint-recommended'), toDependency('remark-toc')], remarkPlugins);
  t(`remark --use 'validate-links=repository:"sampotts/plyr"' "*.md"`, [toBinary('remark'), toDependency('remark-validate-links')], remarkPlugins);
  t('remark . --output --use=sort-definitions -u @double-great/lint-alt-text --frail', [toBinary('remark'), toDependency('remark-sort-definitions'), toDependency('@double-great/remark-lint-alt-text')], remarkPlugins);
  t('remark . -u ./plugins/custom.js', [toBinary('remark'), toModule('./plugins/custom.js')], remarkPlugins);
  t('remark . --quiet', [toBinary('remark')], remarkPlugins);
});

test('getInputsFromScripts (postcss)', () => {
  t('postcss --use autoprefixer --use cssnano ./src/*.css -d ./dist/', [toBinary('postcss'), toModule('autoprefixer'), toModule('cssnano')]);
  t('postcss -u css-mqpacker autoprefixer -r dist/css/login/*.css', [toBinary('postcss'), toModule('css-mqpacker'), toModule('autoprefixer')]);
  t('postcss --u autoprefixer -o ./lib/css/react-redux-toastr.min.css ./lib/css/react-redux-toastr.min.css', [toBinary('postcss'), toModule('autoprefixer')]);
});

test('getInputsFromScripts (commitlint)', () => {
  t('commitlint -x @commitlint/config-conventional --edit', [toBinary('commitlint'), toDependency('@commitlint/config-conventional')]);
  t('commitlint -x angular', [toBinary('commitlint'), toDependency('commitlint-config-angular')]);
  t('commitlint -g ./config/commitlint.config.cjs --edit $1', [toBinary('commitlint'), toConfig('commitlint', './config/commitlint.config.cjs')]);
  t('commitlint --format commitlint-format-junit', [toBinary('commitlint'), toModule('commitlint-format-junit')]);
  t('commitlint -p conventional-changelog-angular -e', [toBinary('commitlint'), toModule('conventional-changelog-angular')]);
  t('npx --no -- commitlint -x $(npm root -g)/@commitlint/config-conventional --edit', [toBinary('commitlint')]);
});

test('getInputsFromScripts (release-it)', () => {
  t('release-it --config=config/release-it/stable.json', [toBinary('release-it'), toConfig('release-it', 'config/release-it/stable.json')]);
  t('release-it --ci --config release-it.config.js --dry-run', [toBinary('release-it'), toConfig('release-it', 'release-it.config.js')]);
  t('release-it -c ../../.release-it.json', [toBinary('release-it'), toConfig('release-it', '../../.release-it.json')]);
  t('release-it -c a.json --config b.json', [toBinary('release-it'), toConfig('release-it', 'a.json'), toConfig('release-it', 'b.json')]);
  t('release-it --no-config --ci', [toBinary('release-it')]);
  t('release-it --config', [toBinary('release-it')]);
});

test('getInputsFromScripts (ava)', () => {
  const bin = toBinary('ava');
  const node = toBinary('node');
  t('ava -c 4', [bin]);
  t('ava --node-arguments="--import ./unused.js" --node-arguments="--loader=esmock"', [bin, node, toModule('esmock')]);
  t(`ava --node-arguments="--import './worker setup.mjs'"`, [bin, node, toModule('./worker setup.mjs')]);
});

test('getInputsFromScripts (nest)', () => {
  t('nest start -c a.json --config nest-cli.worker.json', [toBinary('nest'), toConfig('nest', 'nest-cli.worker.json')]);
  t('nest start --entryFile main --entryFile worker', [toBinary('nest'), toEntryPath(join(cwd, 'src/worker')), toEntryPath(join(cwd, 'worker'))]);
  t('nest generate -c @nestjs/schematics service users', [toBinary('nest')]);
});

test('getInputsFromScripts (rslib)', () => {
  t('rslib build -r client -c rslib.client.ts', [toBinary('rslib')]);
});

test('getInputsFromScripts (markdownlint)', () => {
  t('npx markdownlint-cli --config .markdownlint.json "**/*.md"', [toBinary('markdownlint-cli', opt), toConfig('markdownlint', '.markdownlint.json')]);
});

test('getInputsFromScripts (rsbuild)', () => {
  t('rsbuild build -r client -c rsbuild.client.ts', [toBinary('rsbuild')]);
});

test('getInputsFromScripts (tsup)', () => {
  const entry = toEntry('entry-8.ts', { production: true, allowIncludeExports: true });
  t('tsup unused.ts --entry.content=entry-10.ts', [toBinary('tsup'), toEntryPath('entry-10.ts', { dir: cwd, production: true, allowIncludeExports: true })]);
  t('tsup --clean entry-8.ts', [toBinary('tsup'), entry]);
  t('tsup --keep-names entry-8.ts', [toBinary('tsup')]);
  t('tsup --config custom.ts entry-8.ts', [toBinary('tsup'), toConfig('tsup', 'custom.ts'), entry]);
});

test('getInputsFromScripts (playwright)', () => {
  const playwright = toBinary('playwright');
  t('playwright test --config=tests/e2e/projection-depth.config.ts', [playwright, toConfig('playwright', 'tests/e2e/projection-depth.config.ts')]);
  t('playwright test -c test/e2e', [playwright, toConfig('playwright', './test/e2e/playwright.config')]);
  t('playwright test --config e2e-tests/', [playwright, toConfig('playwright', './e2e-tests/playwright.config')]);
  t('playwright test --reporter=list,./reporter.ts', [playwright, toModule('./reporter.ts', { dir: cwd })]);
  t('playwright test --reporter=@org/reporter,line', [playwright, toModule('@org/reporter', { dir: cwd })]);
  t('playwright test --add-reporter=./reporter.ts', [playwright, toModule('./reporter.ts', { dir: cwd })]);
  t('playwright test --reporter dot', [playwright]);
});

test('getInputsFromScripts ("positionals")', () => {
  t('execa --quiet ./script.js', [toBinary('execa'), toModule('./script.js')]);
  t('npx --yes execa --quiet ./script.js', [toBinary('execa', opt), toModule('./script.js')]);
  t('ts-node --require pkg/register ./main.ts', [toBinary('ts-node'), ts, toModule('pkg/register')]);
  t('ts-node -T ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node --transpile-only ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node --prefer-ts-exts ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node --esm ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node --files --pretty ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node --skip-project --type-check ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node ./main.ts --require pkg/register', [toBinary('ts-node'), ts]);
  t('ts-node -- ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node -P tsconfig.json -r pkg/register ./main.ts', [toBinary('ts-node'), ts, toModule('pkg/register')]);
  t('ts-node -e "console.log(1)" ./main.ts', [toBinary('ts-node')]);
  t('ts-node -D 7006 ./main.ts', [toBinary('ts-node'), ts]);
  t('ts-node-esm ./main.ts', [toBinary('ts-node-esm'), ts]);
  t('babel-node --inspect=0.0.0.0 ./main.ts', [toBinary('babel-node'), ts]);
  t('esbuild --bundle ./main.ts ./worker.ts --outdir=dist', [toBinary('esbuild'), toEntry('./main.ts', { production: true }), toEntry('./worker.ts', { production: true })]);
  t('esbuild --minify --external:react ./main.ts --outdir=dist', [toBinary('esbuild'), toEntry('./main.ts', { production: true })]);
  t('esbuild --bundle "app/javascript/*.*" --outdir=dist', [toBinary('esbuild'), toEntry('app/javascript/*.*', { production: true })]);
  t('vite-node --watch ./main.ts', [toBinary('vite-node'), ts]);
  t('vite-node -w ./main.ts', [toBinary('vite-node'), ts]);
  t('vite-node --inspect ./main.ts', [toBinary('vite-node'), ts]);
  t('vite-node --script ./main.ts', [toBinary('vite-node'), ts]);
  t('vite-node ./main.ts build', [toBinary('vite-node'), ts]);
  t('zx --quiet script.js', [toBinary('zx'), toModule('script.js')]);
  t('zx --install script.js', [toBinary('zx'), toModule('script.js')]);
  t('zx --install false script.js', [toBinary('zx'), toModule('script.js')]);
  t('zx --repl script.js', [toBinary('zx')]);
  t('npx --yes zx --quiet script.js', [toBinary('zx', opt), toModule('script.js')]);
  t('jiti script.js', [toBinary('jiti'), toModule('script.js')]);
  t('npx jiti script.js', [toBinary('jiti', opt), toModule('script.js')]);
  t('npx --yes jiti script.js', [toBinary('jiti', opt), toModule('script.js')]);
  t('npx --no jiti script.js', [toBinary('jiti'), toModule('script.js')]);
});

test('getInputsFromScripts (eleventy)', () => {
  const bin = toBinary('eleventy');
  t('eleventy --config=config/eleventy.config.js --serve', [bin, toConfig('eleventy', 'config/eleventy.config.js')]);
  t('eleventy --config .eleventy.cjs --watch', [bin, toConfig('eleventy', '.eleventy.cjs')]);
  t('eleventy --config a.config.js --config b.config.js', [bin, toConfig('eleventy', 'a.config.js'), toConfig('eleventy', 'b.config.js')]);
  t('npx @11ty/eleventy --config=_build/eleventy.js', [toDependency('@11ty/eleventy', opt), toConfig('eleventy', '_build/eleventy.js')]);
  t('eleventy --input=src --output=dist --serve', [bin]);
});

test('getInputsFromScripts (docusaurus)', () => {
  const bin = toBinary('docusaurus');
  const swizzleInputs = _getInputsFromScripts('docusaurus swizzle theme component site --config config/docusaurus.swizzle.config.js', {
    cwd,
    rootCwd: cwd,
    manifest: toManifest(),
    rootManifest: undefined,
    getManifest: () => undefined,
    containingFilePath,
  });
  assert.deepEqual(swizzleInputs, [bin, toConfig('docusaurus', 'config/docusaurus.swizzle.config.js', { dir: join(cwd, 'site') })]);
  t('docusaurus build --config a.config.js --config b.config.js', [bin, toConfig('docusaurus', 'b.config.js', { dir: cwd })]);
});

test('getInputsFromScripts (babel-node)', () => {
  const bin = toBinary('babel-node');
  t('babel-node --presets react,es2015 ./main.ts', [bin, ts, toModule('babel-preset-react'), toModule('babel-preset-es2015')]);
  t('babel-node -b @babel/preset-env ./main.ts', [bin, ts, toModule('@babel/preset-env')]);
  t('babel-node -w @babel/plugin-transform-modules-commonjs ./main.ts', [bin, ts, toModule('@babel/plugin-transform-modules-commonjs')]);
  t('babel-node --plugins=transform-es2015-modules-commonjs ./node_modules/.bin/karma start', [bin, toBinary('karma'), toModule('babel-plugin-transform-es2015-modules-commonjs')]);
  t('babel-node --config-file=./scripts/babel.config.json --extensions=".ts,.tsx" ./main.ts', [bin, ts, toConfig('babel', './scripts/babel.config.json', { dir: cwd })]);
  t('babel-node --config-file ./babel.node.json ./main.ts', [bin, ts, toConfig('babel', './babel.node.json', { dir: cwd })]);
  t('babel-node --config-file ./babel.a.json --config-file ./babel.b.json ./main.ts', [bin, ts, toConfig('babel', './babel.b.json', { dir: cwd })]);
  t('babel-node -r dotenv/config -x .ts -- ./main.ts', [bin, ts, toModule('dotenv/config')]);
  t('babel-node --require dotenv/config --extensions .ts ./main.ts', [bin, ts, toModule('dotenv/config')]);
  t('babel-node -o src -i dist ./main.ts', [bin, ts]);
  t('babel-node --only src --ignore dist ./main.ts', [bin, ts]);
  t('babel-node --env-name test --root-mode upward ./main.ts', [bin, ts]);
  t('babel-node --inspect ./main.ts', [bin, ts]);
  t('babel-node ./main.ts --presets react -r dotenv/config', [bin, ts, toModule('dotenv/config'), toModule('babel-preset-react')]);
  t('babel-node -- ./main.ts --presets react', [bin, ts]);
});

test('getInputsFromScripts (ts-node-dev)', () => {
  t('ts-node-dev ./main.ts', [toBinary('ts-node-dev'), ts]);
  t('ts-node-dev --respawn --transpile-only ./main.ts', [toBinary('ts-node-dev'), ts]);
  t('ts-node-dev --respawn --watch src,config ./main.ts', [toBinary('ts-node-dev'), ts]);
  t('ts-node-dev --inspect -- ./main.ts', [toBinary('ts-node-dev'), ts]);
  t('tsnd -r pkg/register --project tsconfig.json ./main.ts --port 3000', [toBinary('tsnd'), ts, toModule('pkg/register')]);
});

test('getInputsFromScripts (c8)', () => {
  t('c8 program', [toBinary('c8'), toBinary('program')], forwardedArgs);
  t('c8 node ./script.js', [toBinary('c8'), toBinary('node'), js]);
  t('c8 node -- ./script.js', [toBinary('c8'), toBinary('node'), js]);
  t('c8 node -r ./require.js -- ./script.js', [toBinary('c8'), toBinary('node'), js, req]);
  t('c8 -- node ./script.js', [toBinary('c8'), toBinary('node'), js]);
  t('c8 node ./script.js -- --import unused-dep', [toBinary('c8'), toBinary('node'), js]);
  t('c8 npm test', [toBinary('c8')]);
  t('c8 check-coverage --lines 95 --per-file npm test', [toBinary('c8')]);
  t('c8 report', [toBinary('c8')]);
  t('c8 report --reporter=lcov', [toBinary('c8')]);
  t("c8 --reporter=lcov --reporter text mocha 'test/**/*.spec.js'", [toBinary('c8'), toBinary('mocha'), toEntry('test/**/*.spec.js')]);
  t('c8 --reporter=lcov --reporter text node --test --test-reporter=@org/rep', [toBinary('c8'), toBinary('node'), toModule('@org/rep')]);
  t('c8 --100 node --test', [toBinary('c8'), toBinary('node')]);
  t('c8 --reporter node node ./script.js', [toBinary('c8'), toBinary('node'), js]);
});

test('getInputsFromScripts (nyc)', () => {
  t('nyc program', [toBinary('nyc'), toBinary('program')], forwardedArgs);
  t('nyc node ./script.js', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc node -- ./script.js', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc node ./script.js -- --import unused-dep', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc -- node ./script.js -- --import unused-dep', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc node --import tsx ./script.js', [toBinary('nyc'), toBinary('node'), js, toModule('tsx')]);
  t('nyc npm test', [toBinary('nyc')]);
  t('nyc report --reporter=text-lcov', [toBinary('nyc')]);
  t('nyc check-coverage --lines 95 --per-file', [toBinary('nyc')]);
  t("nyc --reporter=lcov --reporter text mocha 'test/**/*.spec.js'", [toBinary('nyc'), toBinary('mocha'), toEntry('test/**/*.spec.js')]);
  t('nyc --all -s node ./script.js', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc --require ./require.js node ./script.js', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc -i ./require.js node ./script.js', [toBinary('nyc'), toBinary('node'), js]);
  t('nyc --exclude node node ./script.js', [toBinary('nyc'), toBinary('node'), js]);
});

test('getInputsFromScripts (nodemon)', () => {
  t('nodemon --require dotenv/config ./script.js --watch ./script.js', [toBinary('nodemon'), toModule('dotenv/config')]);
  t("nodemon --exec 'ts-node --esm' ./main.ts | pino-pretty", [toBinary('nodemon'), toBinary('ts-node'), toBinary('pino-pretty')]);
  t("nodemon -e ts -x 'node ./script.js'", [toBinary('nodemon'), toBinary('node'), js]);
  t('nodemon ./script.js', [toBinary('nodemon')]);
});

test('getInputsFromScripts (concurrently)', () => {
  t('concurrently some:script npm:version:node', [toBinary('concurrently')]);
  t('concurrently "tsx watch s.ts" "tsx watch c.ts"', [toBinary('concurrently'), toBinary('tsx'), toEntryPath('s.ts', opt), toBinary('tsx'), toEntryPath('c.ts', opt)]);
  t('sleep 2 && concurrently "npm:watch-*"', [toBinary('sleep'), toBinary('concurrently')]);
  t('concurrently -g -c red,green,yellow,blue,magenta pnpm:lint:*', [toBinary('concurrently')]);
  t('concurrently "npm:lint:*(!fix)" program --names "lint:" --prefixColors auto', [toBinary('concurrently'), toBinary('program')]);
  t('concurrently -k "tsx watch s.ts" vite', [toBinary('concurrently'), toBinary('tsx'), toEntryPath('s.ts', opt), toBinary('vite')]);
  t('concurrently --kill-others-on-fail --raw "tsx watch s.ts" vite', [toBinary('concurrently'), toBinary('tsx'), toEntryPath('s.ts', opt), toBinary('vite')]);
});

test('getInputsFromScripts (start-server-and-test)', () => {
  t('start-server-and-test start http://localhost:3000 test', [toBinary('start-server-and-test')], lifecycle);
  t("start-server-and-test 'tsx ./main.ts' 3000 'node ./script.js'", [toBinary('start-server-and-test'), toBinary('tsx'), ts, toBinary('node'), js]);
  t("start-test --expect 404 start :3000 'node ./script.js'", [toBinary('start-test'), toBinary('node'), js], lifecycle);
  t("server-test start 3000 'tsx ./main.ts' http-get://localhost:3001 test", [toBinary('server-test'), toBinary('tsx'), ts], lifecycle);
  t("start-server-and-test 'tsx ./main.ts' '3000|3001' 'node ./script.js'", [toBinary('start-server-and-test'), toBinary('tsx'), ts, toBinary('node'), js]);
  t("server-test '8000|9000' test", [toBinary('server-test')], lifecycle);
  t("server-test '8000|9000'", [toBinary('server-test')]);
  t("start-test '3000|3001' 'node ./script.js'", [toBinary('start-test'), toBinary('node'), js]);
  t("start-test 'node ./script.js' '3000|3001'", [toBinary('start-test'), toBinary('node'), js]);
  t("start-server-and-test --expect 404 eval:server http://localhost:8976 'vitest run --testTimeout=60000 --config vitest.config.evals.ts'", [toBinary('start-server-and-test'), toBinary('vitest'), toConfig('vitest', 'vitest.config.evals.ts')]);
  t(`start-test -- 'tsx "./server files/main.ts"' 3000 'node -- ./script.js'`, [toBinary('start-test'), toBinary('tsx'), toEntryPath('./server files/main.ts', opt), toBinary('node'), js]);
  t("server-test 'tsx ./main.ts # start the dev server' 3000 'node ./script.js'", [toBinary('server-test'), toBinary('tsx'), ts, toBinary('node'), js]);
});

test('getInputsFromScripts (forwarded commands keep their own separator)', () => {
  t('mocha test/a.js -- test/b.js', [toBinary('mocha'), toEntry('test/a.js'), toEntry('test/b.js')]);
  t('dotenvx run -- mocha test/a.js -- test/b.js', [toBinary('dotenvx'), toBinary('mocha'), toEntry('test/a.js'), toEntry('test/b.js')]);
  t('cross-env A=1 mocha test/a.js -- test/b.js', [toBinary('cross-env'), toBinary('mocha'), toEntry('test/a.js'), toEntry('test/b.js')]);
  t('c8 node -p 0 -- ./script.js', [toBinary('c8'), toBinary('node')]);
  t('cross-env A=1 node -e "require(1)" -- ./script.js', [toBinary('cross-env'), toBinary('node')]);
  t('yarn exec -- tsx ./main.ts', [toBinary('tsx'), ts]);
});

test('getInputsFromScripts (double-dash)', () => {
  t('dotenvx run --convention=nextjs -- tsx watch src/index.ts', [toBinary('dotenvx'), toBinary('tsx'), toEntryPath('src/index.ts', opt)]);
  t('env-cmd --no-overrides -- tsx watch src/index.ts', [toBinary('env-cmd'), toBinary('tsx'), toEntryPath('src/index.ts', opt)]);
  t('env-cmd -f .env.local node ./script.js', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -f .env.local node -- ./script.js', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -e production --silent node ./script.js', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -x --no-override --fallback node ./script.js', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -e test,production -- node ./script.js', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd --environments test,production --silent node ./script.js -- --import unused-dep', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -e test -- node ./script.js -- --import unused-dep', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -e test -- node ./script.js --port 3000', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -f .env node ./script.js -- --import unused-dep', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -f .env -- node ./script.js -- --import unused-dep', [toBinary('env-cmd'), toBinary('node'), js]);
  t('env-cmd -f .env --use-shell "node ./script.js && tsx ./main.ts"', [toBinary('env-cmd'), toBinary('node'), js, toBinary('tsx'), ts]);
  t('env-cmd -f .env --use-shell -- "node ./script.js && tsx ./main.ts"', [toBinary('env-cmd'), toBinary('node'), js, toBinary('tsx'), ts]);
  t('op run --env-file=.env -- node server.ts', [toBinary('op'), toBinary('node'), toEntryPath('server.ts', opt)]);
  t('op run --env-file=.env -- node --import=mocks.ts server.ts', [toBinary('op'), toBinary('node'), toEntryPath('server.ts', opt), toModule('mocks.ts')]);
  t('doppler run -- node server.ts', [toBinary('doppler'), toBinary('node'), toEntryPath('server.ts', opt)]);
  t('doppler run -c prod --project app -- tsx watch src/index.ts', [toBinary('doppler'), toBinary('tsx'), toEntryPath('src/index.ts', opt)]);
  t('infisical run --env=dev -- tsx src/seed.ts', [toBinary('infisical'), toBinary('tsx'), toEntryPath('src/seed.ts', opt)]);
  t('percy exec -- cypress run --record', [toBinary('percy'), toBinary('cypress')]);
  t("onchange '**/*.md' -- prettier --write {{changed}}", [toBinary('onchange'), toBinary('prettier')]);
  t("onchange -i -k 'src/**/*.ts' -- node ./script.js", [toBinary('onchange'), toBinary('node'), js]);
  t('dotenvx run -- node ./script.js -- --import unused-dep', [toBinary('dotenvx'), toBinary('node'), js]);
  t('dotenvx run -- node -- ./script.js', [toBinary('dotenvx'), toBinary('node'), js]);
  t('dotenvx run -- node -r ./require.js -- ./script.js', [toBinary('dotenvx'), toBinary('node'), js, req]);
  t('dotenvx run -- node -- ./script.js -- --import unused-dep', [toBinary('dotenvx'), toBinary('node'), js]);
  t('dotenvx run -- node --max-old-space-size=1536 -- ./script.js', [toBinary('dotenvx'), toBinary('node'), js]);
  t('dotenvx run -- ts-node --files -- ./main.ts', [toBinary('dotenvx'), toBinary('ts-node'), ts]);
  t('dotenvx run -- tsx -- ./main.ts', [toBinary('dotenvx'), toBinary('tsx'), ts]);
  t('dotenvx run -- glob -- "*.js"', [toBinary('dotenvx'), toBinary('glob'), toEntry('*.js')]);
  t('cross-env A=1 tsx -- ./main.ts', [toBinary('cross-env'), toBinary('tsx'), ts]);
  t('dotenvx run -- pnpm tsx -- ./main.ts', [toBinary('dotenvx'), toBinary('tsx'), ts]);
  t('dotenvx run -- yarn exec -- tsx ./main.ts', [toBinary('dotenvx'), toBinary('tsx'), ts]);
  t('dotenvx run -- mocha -- ./main.ts', [toBinary('dotenvx'), toBinary('mocha'), toEntry('./main.ts')]);
  t('op run --env-file=.env -- node ./script.js -- --import unused-dep', [toBinary('op'), toBinary('node'), js]);
});

test('getInputsFromScripts (graphql-codegen)', () => {
  const binary = toBinary('graphql-codegen');
  const config = toConfig('graphql-codegen', 'codegen.ts');
  const dotenv = toModule('dotenv/config');
  const tsconfigPaths = toModule('tsconfig-paths/register');
  t('graphql-codegen --config codegen.ts', [binary, config]);
  t('graphql-codegen -r dotenv/config --config codegen.ts', [binary, dotenv, config]);
  t('graphql-codegen --require dotenv/config --require tsconfig-paths/register', [binary, dotenv, tsconfigPaths]);
});

test('getInputsFromScripts (env-cmd environments)', () => {
  t('env-cmd -e dev rollup -c', [toBinary('env-cmd'), toBinary('rollup')]);
  t('env-cmd -e integration-tests node ./build-integration-test/integrationTests/index.js', [toBinary('env-cmd'), toBinary('node'), toEntryPath('./build-integration-test/integrationTests/index.js', opt)]);
  t('env-cmd -e mocha nyc mocha', [toBinary('env-cmd'), toBinary('nyc'), toBinary('mocha')]);
  t('env-cmd -e "traQ,firefox" ts-node --transpile-only ./scripts/watch.ts', [toBinary('env-cmd'), toBinary('ts-node'), toEntryPath('./scripts/watch.ts', opt)]);
  t('env-cmd -e version -- run-s update:*', [toBinary('env-cmd'), toBinary('run-s')]);
});

test('getInputsFromScripts (sst)', () => {
  const config = toConfig('sst', 'infra/sst.config.ts');
  t('sst deploy --stage production', [toBinary('sst')]);
  t('sst --config infra/sst.config.ts dev', [toBinary('sst'), config]);
  t('sst deploy --config infra/sst.config.ts --stage production', [toBinary('sst'), config]);
  t('sst shell -- vitest --config vitest.e2e.ts', [toBinary('sst'), toBinary('vitest'), toConfig('vitest', 'vitest.e2e.ts')]);
  t('sst shell', [toBinary('sst')]);
  t('sst shell drizzle-kit', [toBinary('sst'), toBinary('drizzle-kit')]);
  t('sst shell "./scripts/my task.sh"', [toBinary('sst'), toEntry('./scripts/my task.sh')]);
  t('sst shell --stage dev -- tsx ./main.ts', [toBinary('sst'), toBinary('tsx'), ts]);
  t('sst shell --stage node node ./script.js', [toBinary('sst'), toBinary('node'), js]);
  t('sst shell -- tsx "./scripts/my task.ts"', [toBinary('sst'), toBinary('tsx'), toEntryPath('./scripts/my task.ts', opt)]);
  t('sst --config infra/sst.config.ts shell tsx ./main.ts', [toBinary('sst'), toBinary('tsx'), ts, config]);
  t('sst --stage dev shell -- tsx ./main.ts', [toBinary('sst'), toBinary('tsx'), ts]);
  t('sst dev next dev', [toBinary('sst'), toBinary('next')]);
  t('sst dev -- tsx "./scripts/my task.ts"', [toBinary('sst'), toBinary('tsx'), toEntryPath('./scripts/my task.ts', opt)]);
});

test('getInputsFromScripts (sst bind and env)', () => {
  t('sst bind vitest run', [toBinary('sst'), toBinary('vitest')]);
  t('sst env vitest run', [toBinary('sst'), toBinary('vitest')]);
  t('sst bind "tsx ./main.ts"', [toBinary('sst'), toBinary('tsx'), ts]);
  t('sst bind --script "node --import tsx" ./main.ts', [toBinary('sst'), toBinary('node'), ts, toModule('tsx')]);
  t(`sst env 'node "./scripts/my task.js"' input`, [toBinary('sst'), toBinary('node'), toEntryPath('./scripts/my task.js', opt)]);
});

test('getInputsFromScripts (command flags)', () => {
  t('doppler run --command="node server.ts"', [toBinary('doppler'), toBinary('node'), toEntryPath('server.ts', opt)]);
  t("doppler run -c prod --command 'tsx watch src/index.ts'", [toBinary('doppler'), toBinary('tsx'), toEntryPath('src/index.ts', opt)]);
  t("infisical run --env=dev --command 'tsx src/seed.ts && node server.ts'", [toBinary('infisical'), toBinary('tsx'), toEntryPath('src/seed.ts', opt), toBinary('node'), toEntryPath('server.ts', opt)]);
  t('infisical run -c "node server.ts"', [toBinary('infisical'), toBinary('node'), toEntryPath('server.ts', opt)]);
  t("dotenv -e ../.env -- sh -c 'NEXT_MANUAL_SIG_HANDLE=true next start'", [toBinary('dotenv'), toBinary('sh'), toBinary('next')]);
  t(`pnpm --recursive --filter='./packages/*' exec sh -c 'out=$(mktemp -d) && publint run "$out"/*.tgz --strict'`, [toBinary('sh'), toBinary('mktemp'), toBinary('publint')]);
  t("bash -ec 'node ./script.js'", [toBinary('bash'), toBinary('node'), js]);
  t('bash ./build.sh -c release', [toBinary('bash')]);
  t(`chokidar "src/babel/**/*.js" --initial -c "node ./script.js"`, [toBinary('chokidar'), toBinary('node'), js]);
  t("chokidar '*.css' --ignore '*.min.css' --command 'node ./script.js'", [toBinary('chokidar'), toBinary('node'), js]);
  t('tsc-watch --onSuccess "node ./script.js"', [toBinary('tsc-watch'), toBinary('node'), js]);
  t('tsc-watch --onFirstSuccess "nodemon dist/server.js"', [toBinary('tsc-watch'), toBinary('nodemon')]);
  t('tsc-watch -p tsconfig.build.json --onCompilationComplete "tsc-alias -p tsconfig.build.json"', [toBinary('tsc-watch'), toBinary('tsc-alias')]);
});

test('getInputsFromScripts (advanced bash syntax)', () => {
  t('if test "$NODE_ENV" = "production" ; then make install ; fi ', [toBinary('make')]);
  t('if test -f a; then make a; elif test -f b; then node ./script.js; fi', [toBinary('make'), toBinary('node'), js]);
  t('node -e "if (NODE_ENV === \'production\'){process.exit(1)} " || make install', [toBinary('node'), toBinary('make')]);
  t('if ! npx pkg --verbose ; then exit 1 ; fi', [toBinary('pkg', opt), toBinary('exit')]);
  t('exec < /dev/tty && node_modules/.bin/cz --hook || true', [toBinary('exec'), toBinary('cz'), toBinary('true')]);
  t('f() { vite build "$@" || (echo content; exit 1;) }; f', [toBinary('vite'), toBinary('echo'), toBinary('exit')]);
  t('var=$(node ./script.js)', [toBinary('node'), js]);
  t('case $1 in start) node ./script.js;; esac', [toBinary('node'), js]);
  t('echo ${x:-$(node ./script.js)} "${y:-$(node ./main.ts)}"', [toBinary('echo'), toBinary('node'), js, toBinary('node'), ts]);
  t('echo {$(node ./script.js),x} @($(node ./main.ts)|y)', [toBinary('echo'), toBinary('node'), js, toBinary('node'), ts]);
  t('echo $(( $(node ./script.js) + 1 )); (( $(node ./main.ts) ))', [toBinary('echo'), toBinary('node'), js, toBinary('node'), ts]);
  t('cat <<EOF >$(node ./main.ts)\n$(node ./script.js)\nEOF', [toBinary('cat'), toBinary('node'), js, toBinary('node'), ts]);
  t('for f in $(node ./script.js); do node ./main.ts; done', [toBinary('node'), js, toBinary('node'), ts]);
  t('var=`node ./script.js`;var=`node ./require.js`', [toBinary('node'), js, toBinary('node'), toEntryPath('./require.js', opt)]);
  t('diff <(eslint --format json .) expected.json', [toBinary('diff'), toBinary('eslint'), toDependency('eslint-formatter-json', { optional: true })]);
  t('until curl -s localhost:3000; do sleep 1; done', [toBinary('curl'), toBinary('sleep')]);
  t('coproc eslint .', [toBinary('eslint')]);
  t('#!/bin/sh\n. "$(dirname "$0")/_/husky.sh"\nnpx lint-staged', [toBinary('dirname'), toBinary('lint-staged', opt)]);
  t('pnpm lint-staged\r\nnode ./script.js\r\n', [toBinary('lint-staged'), toBinary('node'), js]);
  t(`for S in "s"; do\n\tnpx rc@0.6.0\n\tnpx @scope/rc@0.6.0\ndone`, [toDependency('rc', opt), toDependency('@scope/rc', opt)]);
  t('curl', [], forwardedArgs);
  t('program -- mvn exec:java -Dexec.args="-g -f"', [], forwardedArgs);
  t('node --maxWorkers="$(node -e \'process.stdout.write(os.cpus().length.toString())\')"', [toBinary('node'), toBinary('node')]);
  t(`pnpm exec "cat package.json | jq -r '\"\(.name)@\(.version)\"'" | sort`, [toBinary('cat'), toBinary('jq')]);
  t('mocha --exit --reporter ${REPORTER:-spec}', [toBinary('mocha')]);
  t('node --require "$PRELOAD" ./script.js', [toBinary('node'), js]);
  t('node --import $(node ./main.ts) ./script.js', [toBinary('node'), js, toBinary('node'), ts]);
});

test('getInputsFromScripts (shell exec)', () => {
  t('exec node ./script.js', [toBinary('exec'), toBinary('node'), js]);
  t('exec tsx ./main.ts', [toBinary('exec'), toBinary('tsx'), ts]);
  t('NODE_ENV=production exec node --require ./require.js ./script.js', [toBinary('exec'), toBinary('node'), js, req]);
});

test('getInputsFromScripts (redirects and shell command wrappers)', () => {
  t('node >output.log ./script.js', [toBinary('node'), js]);
  t('>output.log NODE_OPTIONS="--require pkg-a" node ./script.js', [toBinary('node'), js, toModule('pkg-a')]);
  t('cross-env >output.log NODE_ENV=test node ./script.js', [toBinary('cross-env'), toBinary('node'), js]);
  t('cross-env MODE=test node -- ./script.js', [toBinary('cross-env'), toBinary('node'), js]);
  t('time -p ! { node ./script.js; } >output.log', [toBinary('node'), js]);
  t('time', []);
  t('!', []);
});

test('getInputsFromScripts (structured assignments)', () => {
  t('export RESULT=$(node ./script.js)', [toBinary('export'), toBinary('node'), js]);
  t('RESULT=($(node ./script.js))', [toBinary('node'), js]);
  t('NODE_OPTIONS=(--require pkg-a) node ./script.js', [toBinary('node'), js]);
});

test('getInputsFromScripts (plugins → double-dash)', () => {
  t('eslint --fix -- src/', [toBinary('eslint')]);
  t('vitest -c vitest.unit.config.ts -- --bail 1', [toBinary('vitest'), toConfig('vitest', 'vitest.unit.config.ts')]);
  t('tsc -p tsconfig.lib.json -- --verbose', [toBinary('tsc'), toConfig('typescript', 'tsconfig.lib.json')]);
  t('nx exec -- vitest --config vitest.int.config.ts', [toBinary('nx'), toBinary('vitest'), toConfig('vitest', 'vitest.int.config.ts')]);
});

test('getInputsFromScripts (typedoc themes)', () => {
  t('typedoc --theme default', [toBinary('typedoc')]);
  t('typedoc --theme typedoc-github-theme', [toBinary('typedoc'), toModule('typedoc-github-theme')]);
});

test('getInputsFromScripts (cucumber)', () => {
  t('cucumber-js --require-module ts-node/register --require-module tsconfig-paths/register --require "test/integration/**/*.ts"', [toBinary('cucumber-js'), toModule('ts-node/register'), toModule('tsconfig-paths/register'), toEntry('test/integration/**/*.ts')]);
  t('cucumber-js --require-module=ts-node/register -r src/test.ts', [toBinary('cucumber-js'), toModule('ts-node/register'), toEntry('src/test.ts')]);
  t("cucumber-js --loader ts-node/esm --import './features/**/*.ts'", [toBinary('cucumber-js'), toModule('ts-node/esm'), toEntry('./features/**/*.ts')]);
  t('cucumber-js -l ts-node/esm -i src/steps.ts', [toBinary('cucumber-js'), toModule('ts-node/esm'), toEntry('src/steps.ts')]);
  t('cucumber-js --config config/cucumber.json', [toBinary('cucumber-js'), toConfig('cucumber', 'config/cucumber.json')]);
  t('cucumber-js --config=config/cucumber.json', [toBinary('cucumber-js'), toConfig('cucumber', 'config/cucumber.json')]);
  t('cucumber-js -c config/cucumber.json -p default', [toBinary('cucumber-js'), toConfig('cucumber', 'config/cucumber.json')]);
  t('cucumber-js -pci -fprogress', [toBinary('cucumber-js')]);
});

test('getInputsFromScripts (plugins → config)', () => {
  t('tsc -p tsconfig.app.json', [toBinary('tsc'), toConfig('typescript', 'tsconfig.app.json')]);
  t('tsc -p a.json -p b.json', [toBinary('tsc'), toConfig('typescript', 'a.json'), toConfig('typescript', 'b.json')]);
  t('tsc -b tsconfig.build.json', [toBinary('tsc'), toConfig('typescript', 'tsconfig.build.json', { dir: cwd })]);
  t('tsc --build -f src test', [toBinary('tsc'), toConfig('typescript', 'src/tsconfig.json', { dir: cwd }), toConfig('typescript', 'test/tsconfig.json', { dir: cwd })]);
  t('tsc -b -v packages', [toBinary('tsc'), toConfig('typescript', 'packages/tsconfig.json', { dir: cwd })]);
  t('tsc -b', [toBinary('tsc')]);
  t('tsup -c tsup.server.json', [toBinary('tsup'), toConfig('tsup', 'tsup.server.json')]);
  t('astro build --root site --config config/site.mjs', [toBinary('astro')]);
  t('prettier --write --config=my-prettier-settings.js', [toBinary('prettier'), toConfig('prettier', 'my-prettier-settings.js')]);
  t('webpack --config a.js --config b.js --merge', [toBinary('webpack'), toConfig('webpack', 'a.js'), toConfig('webpack', 'b.js'), toDependency('webpack-cli')]);
  t('cypress run -C cypress.ci.config.ts --config baseUrl=http://localhost:3000', [toBinary('cypress'), toConfig('cypress', 'cypress.ci.config.ts')]);
  t('lingui extract --config', [toBinary('lingui')]);
  t('prettier --config --write', [toBinary('prettier')]);
  t('wdio run --cpu-prof ./config/wdio.e2e.ts', [toBinary('wdio'), toConfig('webdriver-io', './config/wdio.e2e.ts')]);
  t('wdio run --heap-prof ./config/wdio.e2e.ts', [toBinary('wdio'), toConfig('webdriver-io', './config/wdio.e2e.ts')]);
});

test('getInputsFromScripts (plugins → resolve)', () => {
  t('prettier --check . --plugin prettier-plugin-svelte', [toBinary('prettier'), toModule('prettier-plugin-svelte')]);
  t('prettier --plugin=prettier-plugin-astro --plugin=./prettier-plugin.js', [toBinary('prettier'), toModule('prettier-plugin-astro'), toModule('./prettier-plugin.js')]);
  t('prettier --plugin --write', [toBinary('prettier')]);
});

test('getInputsFromScripts (plugins → fromArgs)', () => {
  t('glob --cmd', [toBinary('glob')]);
  t('glob -c', [toBinary('glob')]);
  t('glob --cmd "node ./script.js" "*.js"', [toBinary('glob'), toEntry('*.js'), toBinary('node'), js]);
  t('glob -c "node ./script.js" "*.js"', [toBinary('glob'), toEntry('*.js'), toBinary('node'), js]);
  t('nodemon --exec', [toBinary('nodemon')]);
});

test('getInputsFromScripts (firebase)', () => {
  t('firebase emulators:exec --only firestore "node ./script.js"', [toBinary('firebase'), toBinary('node'), js]);
  t('firebase emulators:exec --ui "node ./script.js" -P demo-test', [toBinary('firebase'), toBinary('node'), js]);
  t('npx firebase-tools@15 emulators:exec --only auth "node tests/e2e.mjs"', [toDependency('firebase-tools', opt), toBinary('node'), toEntryPath('tests/e2e.mjs', opt)]);
  t(`firebase emulators:exec 'node "./scripts/my task.js" && tsx ./main.ts'`, [toBinary('firebase'), toBinary('node'), toEntryPath('./scripts/my task.js', opt), toBinary('tsx'), ts]);
  t('firebase deploy --only hosting', [toBinary('firebase')]);
});

test('getInputsFromScripts (find -exec)', () => {
  t("find blah -exec node -r {} ';'", [toBinary('find'), toBinary('node')]);
  t('find blah -exec node -r {} \\;', [toBinary('find'), toBinary('node')]);
  t('find blah -execdir node -r {} +', [toBinary('find'), toBinary('node')]);
  t('find blah -name "*.ts"', [toBinary('find')]);
});

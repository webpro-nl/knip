import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import slidev from '../../src/plugins/slidev/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/slidev');

test('Find dependencies and entries with the Slidev plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['setup/helpers/unused.ts', 'snippets/unused.ts']);

  assert(issues.dependencies['package.json']['@slidev/theme-bricks']);
  assert(issues.dependencies['package.json']['@slidev/addon-monaco']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    dependencies: 2,
    processed: 24,
    total: 24,
  });
});

test('Find dependencies and entries with the Slidev plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['setup/helpers/unused.ts', 'snippets/unused.ts']);
  assert(issues.dependencies['package.json']['@slidev/cli']);
  assert(issues.dependencies['package.json']['@slidev/theme-bricks']);
  assert(issues.dependencies['package.json']['@slidev/addon-monaco']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    dependencies: 3,
    processed: 20,
    total: 24,
  });
});

test('Slidev parseConfig skips unparseable slides and keeps headmatter after leading comments', async () => {
  const source = [
    '<!-- leading comment -->',
    '---',
    'theme: seriph',
    '---',
    '',
    '---',
    '# Slide 2',
    '[link](https://example.com)',
    '---',
    '',
    '---',
    'src: ./sections/extra.md',
    '---',
  ].join('\n');

  const blocks = await slidev.parseConfig!(source);
  assert.deepEqual(blocks, [{ theme: 'seriph' }, { src: './sections/extra.md' }]);

  const yamlBlockSource = [
    '---',
    'theme: seriph',
    '---',
    '',
    '# Slide 1',
    '',
    '---',
    '```yaml',
    'src: ./sections/yaml.md',
    '```',
  ].join('\n');
  const yamlBlocks = await slidev.parseConfig!(yamlBlockSource);
  assert.deepEqual(yamlBlocks, [{ theme: 'seriph' }, { src: './sections/yaml.md' }]);
});

test('Slidev resolveConfig merges addons with config.addons and skips empty src', async () => {
  const blocks = [
    {
      addons: ['@slidev/addon-katex'],
      config: { addons: ['excalidraw'] },
    },
    { src: '#1' },
    { src: '' },
  ];
  const inputs = await slidev.resolveConfig!(blocks, {
    cwd,
    configFileDir: cwd,
    configFilePath: `${cwd}/slides.md`,
    config: {},
    manifest: {
      allDependencies: new Set(['@slidev/addon-katex', 'slidev-addon-excalidraw', '@slidev/theme-default']),
    },
    isResolvedConfigFile: false,
  } as Parameters<NonNullable<typeof slidev.resolveConfig>>[1]);

  const deps = inputs.filter(input => input.type === 'dependency').map(input => input.specifier);
  assert(deps.includes('@slidev/addon-katex'));
  assert(deps.includes('slidev-addon-excalidraw'));
  assert.equal(inputs.filter(input => input.type === 'config').length, 0);
});

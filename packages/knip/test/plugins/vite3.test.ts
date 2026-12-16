import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite3');

test('Find entries from Vite index.html scripts and stylesheets', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // Vite bundles all other files: tags split over lines, quoted either way or not at all, in any case, with
  // percent-encoded or entity-encoded URLs, and `src` after `data-src`. Markup in a script string is not a tag.
  assert.deepEqual(Object.keys(issues.files).sort(), [
    'src/styles/named_reference.scss',
    'src/styles/script-string.scss',
    'src/styles/svg-title.scss',
    'src/unused.ts',
  ]);

  // Known false positives: Vite bundles these files. Only numeric and the five XML character references are decoded,
  // and `<title>` is read as text, also inside `<svg>` where it holds markup.
  assert('src/styles/named_reference.scss' in issues.files);
  assert('src/styles/svg-title.scss' in issues.files);

  // Known false negatives: Vite leaves these files out. A script ends at its first `</script>`, also inside the
  // legacy `<!--` form, and a CDATA section in `<svg>` is read as markup. A classic script is followed for the
  // tools that bundle it.
  assert(!('src/styles/escaped-script.scss' in issues.files));
  assert(!('src/styles/svg-cdata.scss' in issues.files));
  assert(!('src/classic.js' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 4,
    processed: 17,
    total: 17,
  });
});

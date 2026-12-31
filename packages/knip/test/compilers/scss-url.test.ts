import assert from 'node:assert/strict';
import test from 'node:test';
import { compiler } from '../../src/compilers/scss.ts';

test('Compile static local SCSS URLs', () => {
  const scss = `.double { background: url("./double-quoted.jpg"); }
.single { background: url('../single-quoted.jpg'); }
.unquoted { background: url(assets/unquoted.jpg); }
.query { background: url("./query.jpg?v=1#image"); }
.scoped { background: url("@fontsource-variable/archivo/files/archivo.woff2"); }
.external { background: url("https://cdn.example.com/external.jpg"); }
.data { background: url('data:image/svg+xml,<svg></svg>'); }
.protocol-relative { background: url(//cdn.example.com/protocol-relative.jpg); }
.root { background: url("/root.jpg"); }
.fragment { background: url("#image"); }
.empty { background: url(""); }
.variable { background: url($asset); }
.custom-property { background: url(var(--asset)); }
.interpolated { background: url("./#{$asset}.jpg"); }
.newline { background: url("./new
line.jpg"); }
/* .comment { background: url("./commented.jpg"); } */
// .line-comment { background: url("./line-commented.jpg"); }
.string { content: 'url("./string.jpg")'; }`;

  assert.equal(
    compiler(scss, 'styles.scss'),
    `import _$0 from './double-quoted.jpg';
import _$1 from '../single-quoted.jpg';
import _$2 from './assets/unquoted.jpg';
import _$3 from './query.jpg';
import _$4 from '@fontsource-variable/archivo/files/archivo.woff2';`
  );
});

test('Skip SCSS imports with a URL scheme', () => {
  const scss = `@import 'https://fonts.googleapis.com/css2?family=Roboto';
@import '//fonts.googleapis.com/css2?family=Roboto';
@import "http://example.com/a.css";
@use 'sass:math';
@import './local';`;

  assert.equal(
    compiler(scss, 'styles.scss'),
    `import _$0 from './local.scss';
import _$1 from './_local.scss';
import _$2 from './local.sass';
import _$3 from './_local.sass';
import _$4 from './local/_index.scss';
import _$5 from './local/index.scss';
import _$6 from './local/_index.sass';
import _$7 from './local/index.sass';`
  );
});

test('Keep explicit .css SCSS imports without folder-index candidates', () => {
  const scss = `@use "./style.css";
@import "./_reset.css";`;

  assert.equal(
    compiler(scss, 'styles.scss'),
    `import _$0 from './style.css';
import _$1 from './_style.css';
import _$2 from './_reset.css';`
  );
});

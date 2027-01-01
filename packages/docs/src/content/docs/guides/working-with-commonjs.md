---
title: Working with CommonJS
description: Conventions for `module.exports` and `require()` so Knip detects CommonJS named and default exports correctly and avoids false positives.
---

CommonJS is the JavaScript module system using `require()` and `module.exports`
statements.

Knip works well with CommonJS. You don't need to use ES Modules or a
`tsconfig.json` to use Knip.

The dynamic nature of CommonJS leaves room for ambiguity: it's sometimes unclear
whether an export is a default or a named export (and thus how it should be
imported). So we'll have to agree on a few conventions to prevent false
positives. Those conventions are designed to minimize impact on existing
codebases, improve consistency, and ease migration to ES Modules or TypeScript.

For **named exports**, the recommendation is to assign keys to `module.exports`:

```js
const B = function () {};

module.exports.A = { option: true };
module.exports.B = B;
```

Alternatively, assign an object with ONLY shorthand property assignments to
`module.exports`:

```js
const A = function () {};
const B = { option: true };

module.exports = { A, B };
```

Anything else assigned to `module.exports` is considered a default export, and
should be imported as such.

Named exports are used when destructured, or when read as a member of the
variable the module is assigned to:

```js
const { A } = require('./common.js');
const common = require('./common.js');
const runtime = [A, common.B];
```

When that variable is passed on as a whole, all exports of the module are
considered used. The same goes for a `require()` call whose result is passed on
or stored in any other way, such as a function argument, a return value, a
conditional expression or an assignment after the declaration:

```js
const common = require('./common.js');
register(common);

register(require('./common.js'));
const load = () => require('./common.js');
const env = isDev ? require('./dev.js') : require('./prod.js');

let late;
late = require('./common.js');
```

Members read from a default import in an ES Module are traced as well:

```js
import common from './common.js';
const runtime = [common.A, common.B];
```

Named exports may still be reported as unused when they are only read through:

- A `require`d variable that is passed to a constructor (`new Registry(common)`)
  or used in a logical expression (`common || {}`).
- Code located above the `require()` call, such as a function declared earlier
  in the file.
- A default import that is passed on other than as a function argument, such as
  `export { common }` or `{ ...common }`.
- A default import of a module that also has a default export
  (`module.exports = fn` next to `module.exports.A`).

Not recommended per se, but the following import syntax also results in the
named export `A` being used:

```js
const runtime = [require('./common.js').A];
```

Add a non-shorthand property to turn the named object notation into a single
**default export**:

```js
const A = function () {};
const B = { option: true };

module.exports = { __esModule: true, A, B };
```

The `__esModule` key could be named differently (but makes sense given it's an
informal "CJS/ESM interop" standard amongst compilers and bundlers).

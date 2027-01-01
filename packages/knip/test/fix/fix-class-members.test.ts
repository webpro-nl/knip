import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

test('Fix class members', { skip }, async () => {
  const cwd = await copyFixture('fixtures/fix-class-members');
  const options = await createOptions({ cwd, isFix: true, includedIssueTypes: ['classMembers'] });
  const { issues } = await main(options);

  const members = issues.classMembers['service.ts'];
  assert(members['Service.unusedProperty'].isFixed);
  assert(members['Service.unusedMethod'].isFixed);
  assert(members['Service.unusedPair'].isFixed);
  assert(members['Service.unusedOverload'].isFixed);
  assert(!members['Base.overridden'].isFixed);
  assert(!members['Service.written'].isFixed);
  assert(!members['Service.sideEffect'].isFixed);

  assert.equal(
    await readFile(join(cwd, 'service.ts'), 'utf8'),
    `const register = () => 1;

export class Base {
  overridden() {}
}

class Derived extends Base {
  override overridden() {}
}

export const derived = new Derived();

export class Service {
  used = 1;
  written = 1;
  sideEffect = register();

  // Keep this comment
  usedMethod() {
    this.written = 2;
  }

  last() {}
}
`
  );
});

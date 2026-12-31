import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Fix enum and namespace members', async () => {
  const cwd = await copyFixture('fixtures/fix-members');
  const options = await createOptions({ cwd, isFix: true });
  const { issues, counters } = await main(options);

  assert(issues.enumMembers['enums.ts']['Fruits.orange']);
  assert(issues.enumMembers['enums.ts']['Directions.North']);
  assert(issues.enumMembers['enums.ts']['Directions.South']);
  assert(issues.enumMembers['enums.ts']['Directions.West']);
  assert(!issues.enumMembers['enums.ts']['Status.Draft'].isFixed);
  assert(issues.enumMembers['enums.ts']['Status.Paused'].isFixed);
  assert(issues.enumMembers['enums.ts']['Status.Deleted'].isFixed);
  assert.equal(
    await readFile(join(cwd, 'enums.ts'), 'utf8'),
    `export enum Directions {
  East = 2,
  }

export enum Fruits {
  apple = 'apple',
  }

export enum Status {
  Draft,
  Active,
  Archived = 10,
  }
`
  );

  assert(issues.namespaceMembers['namespaces.ts']['Animals.unusedDog']);
  assert(issues.namespaceMembers['namespaces.ts']['Animals.unusedBird']);
  assert(issues.namespaceMembers['namespaces.ts']['Animals.unusedCow']);
  assert(issues.namespaceMembers['namespaces.ts']['Animals.unusedPig']);
  assert(issues.namespaceMembers['namespaces.ts']['Animals.Birds.unusedParrot']);
  assert(issues.namespaceMembers['namespaces.ts']['Shapes.length']);
  assert(issues.namespaceMembers['namespaces.ts']['Shapes.spin']);
  assert(issues.namespaceMembers['namespaces.ts']['Shapes.width']);
  assert(issues.namespaceMembers['namespaces.ts']['Shapes.height']);
  assert(issues.namespaceMembers['namespaces.ts']['Shapes.depth']);
  assert.equal(Object.keys(issues.namespaceMembers['namespaces.ts']).length, 10);
  assert(issues.namespaceMembers['namespaces.ts']['Animals.unusedDog'].isFixed);
  assert(!issues.namespaceMembers['namespaces.ts']['Animals.unusedBird'].isFixed);
  assert(!issues.namespaceMembers['namespaces.ts']['Animals.unusedCow'].isFixed);
  assert(!issues.namespaceMembers['namespaces.ts']['Animals.unusedPig'].isFixed);
  assert.equal(
    await readFile(join(cwd, 'namespaces.ts'), 'utf8'),
    `export namespace Animals {
  export const cat = 'cat';
  export function swim() {}
  export const fish = 'fish',
    unusedBird = 'bird';
  export const unusedCow = 'cow',
    unusedPig = 'pig';

  export namespace Birds {
    export const eagle = 'eagle';
    }
}

export namespace Shapes {
  export abstract class Base {}
  export class Circle extends Base {}

  export namespace Sizes {
    export type Size = number;
    export const small: Size = 1;
  }

  export const area = (size: Sizes.Size) => size;

  export interface Options {
    sides: number;
  }
  export const options: Options = { sides: 4 };

  export function scale(value: number): number;
  export function scale(value: number) {
    return value;
  }
  export const double = () => scale(2);

  export const perimeter = () => [1, 2].length;

  export function measure() {
    const width = 2;
    {
      var height = 3;
    }
    try {
      return width + height;
    } catch (depth) {
      return depth;
    }
  }
}
`
  );

  assert.equal(counters.enumMembers, 1);
  assert.equal(counters.namespaceMembers, 3);
});

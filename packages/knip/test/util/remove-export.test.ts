import assert from 'node:assert/strict';
import test from 'node:test';
import { FIX_FLAGS } from '../../src/constants.ts';
import { keepModuleMarker, removeExport } from '../../src/util/remove-export.ts';

const getOpts = (text: string, value: string, flags = FIX_FLAGS.OBJECT_BINDING | FIX_FLAGS.EMPTY_DECLARATION) => {
  const start = text.indexOf(value);
  return { text, start, end: start + value.length, flags };
};

test('Clean export (FIX_FLAGS.NONE)', () => {
  {
    const text = 'export const x = 1;';
    assert.deepEqual(removeExport(getOpts(text, 'export ', 0)), 'const x = 1;');
  }

  {
    const text = 'export default 1';
    assert.deepEqual(removeExport(getOpts(text, 'export default 1', 0)), '');
  }

  {
    const text = 'export default class X {};';
    assert.deepEqual(removeExport(getOpts(text, 'export default ', 0)), 'class X {};');
  }

  {
    const text = 'export = { x,\ny};';
    assert.deepEqual(removeExport(getOpts(text, 'export = { x,\ny}', 0)), ';');
  }

  {
    const text = 'export const [ AB, CD ] = [1, 2];';
    assert.deepEqual(removeExport(getOpts(text, 'AB', 0)), 'export const [ , CD ] = [1, 2];');
  }
});

test('Clean export (FIX_FLAGS.OBJECT_BINDING) - destructuring', () => {
  {
    const text = 'export const { AB, CD } = {};';
    assert.deepEqual(removeExport(getOpts(text, 'AB', 1)), 'export const {  CD } = {};');
  }

  {
    const text = 'export const { AB: A_B, CD: C_D } = fn();';
    assert.deepEqual(removeExport(getOpts(text, 'AB: A_B', 1)), 'export const {  CD: C_D } = fn();');
  }
});

test('Clean export (FIX_FLAGS.OBJECT_BINDING) - enum', () => {
  {
    const text = 'export enum E { AB = 1, CD = 2 }';
    assert.deepEqual(removeExport(getOpts(text, 'CD = 2', 1)), 'export enum E { AB = 1,  }');
  }

  {
    const text = "export enum E { AB = 'AB', CD = 'CD', }";
    assert.deepEqual(removeExport(getOpts(text, "AB = 'AB'", 1)), "export enum E {  CD = 'CD', }");
  }

  {
    const text = 'export const { AB: A_B, CD: C_D } = fn();';
    assert.deepEqual(removeExport(getOpts(text, 'AB: A_B', 1)), 'export const {  CD: C_D } = fn();');
  }
});

test('Clean export (FIX_FLAGS.WITH_NEWLINE)', () => {
  {
    const text = 'export enum E { AB = 1,\nCD = 2 }';
    assert.deepEqual(removeExport(getOpts(text, 'AB = 1', 5)), 'export enum E { CD = 2 }');
  }
  {
    const text = 'export enum E { AB = 1,\n CD = 2 }';
    assert.deepEqual(removeExport(getOpts(text, 'AB = 1', 5)), 'export enum E { CD = 2 }');
  }
  {
    const text = 'export enum E { AB = 1,\n CD = 2,\n EF = 3 }';
    assert.deepEqual(removeExport(getOpts(text, 'CD = 2', 5)), 'export enum E { AB = 1,\n EF = 3 }');
  }
  {
    const text = 'export enum E { AB = 1,CD = 2,EF = 3 }';
    assert.deepEqual(removeExport(getOpts(text, 'CD = 2', 5)), 'export enum E { AB = 1,EF = 3 }');
  }
  {
    const text = 'export enum E {\tAB = 1,\tCD = 2,\tEF = 3 }';
    assert.deepEqual(removeExport(getOpts(text, 'CD = 2', 5)), 'export enum E {\tAB = 1,\tEF = 3 }');
  }
  {
    const text = 'export enum E {\tAB = 1,\n\tCD = 2,\n\tEF = 3 }';
    assert.deepEqual(removeExport(getOpts(text, 'CD = 2', 5)), 'export enum E {\tAB = 1,\n\tEF = 3 }');
  }
  {
    const text = 'export enum E {\tAB = 1,\n\tCD = 2,\n\tEF = 3,\n}';
    assert.deepEqual(removeExport(getOpts(text, 'EF = 3', 5)), 'export enum E {\tAB = 1,\n\tCD = 2,\n\t}');
  }
  {
    const text = 'export enum E {\tAB = 1,\r\n\tCD = 2,\r\n\tEF = 3,\r\n}';
    assert.deepEqual(removeExport(getOpts(text, 'EF = 3', 5)), 'export enum E {\tAB = 1,\r\n\tCD = 2,\r\n\t}');
  }
});

test('Clean export (FIX_FLAGS.EMPTY_DECLARATION)', () => {
  {
    const text = 'export { AB }';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = 'export { AB, CD }';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), 'export {  CD }');
  }

  {
    const text = 'export { AB, CD, EF }';
    assert.deepEqual(removeExport(getOpts(text, 'CD')), 'export { AB,  EF }');
  }

  {
    const text = 'export { AB, CD } from "specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'CD')), 'export { AB,  } from "specifier"');
  }

  {
    const text = 'export { AB, CD, EF } from "specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'CD')), 'export { AB,  EF } from "specifier"');
  }

  {
    const text = 'export { AB } from "specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = "export { AB } from './specifier'";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = "export { AB as A_B } from './specifier'";
    assert.deepEqual(removeExport(getOpts(text, 'AB as A_B')), '');
  }

  {
    const text = 'export{AB}from"specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = 'export{AB}\n\n\n from\n\n\n "specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = 'export   {   AB       }     from   "specifier"';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = 'export type { AB }';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '');
  }

  {
    const text = 'export { type AB }';
    assert.deepEqual(removeExport(getOpts(text, 'type AB')), '');
  }

  {
    const text = 'export type { AB as A_B }';
    assert.deepEqual(removeExport(getOpts(text, 'AB as A_B')), '');
  }

  {
    const text = 'export { type AB as A_B }';
    assert.deepEqual(removeExport(getOpts(text, 'type AB as A_B')), '');
  }

  {
    const text = 'export { type AB, type CD, type EF }';
    assert.deepEqual(removeExport(getOpts(text, 'type CD')), 'export { type AB,  type EF }');
  }

  {
    const text = 'export { type AB, CD, type EF }';
    assert.deepEqual(removeExport(getOpts(text, 'type AB')), 'export {  CD, type EF }');
  }

  {
    const text = 'export { AB, CD, type EF }';
    assert.deepEqual(removeExport(getOpts(text, 'type EF')), 'export { AB, CD,  }');
  }

  {
    const text = 'export { AB,   \nCD    , \ntype    EF, }';
    assert.deepEqual(removeExport(getOpts(text, 'type    EF')), 'export { AB,   \nCD    , \n }');
  }

  {
    const text = 'export { ,  \ntype    EF, }   from "specifier";';
    assert.deepEqual(removeExport(getOpts(text, 'type    EF')), ';');
  }

  {
    const text = "export { default as AB } from './data.json' with { type: 'json' };\nexport const CD = 1;";
    assert.deepEqual(removeExport(getOpts(text, 'default as AB')), ';\nexport const CD = 1;');
  }

  {
    const text = 'export { AB } from "./data.json"\n  with { type: "json" };';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), ';');
  }

  {
    const text = "export { AB } from './data.json' assert { type: 'json' };";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), ';');
  }

  {
    const text = "export { AB } from './data.json'\u00a0assert { type: 'json' };";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), ';');
  }

  {
    const text = "export type { AB } from 'specifier' with { 'resolution-mode': 'import' };";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), ';');
  }

  {
    const text = "export { AB, CD } from './data.json' with { type: 'json' };";
    assert.deepEqual(removeExport(getOpts(text, 'CD')), "export { AB,  } from './data.json' with { type: 'json' };");
  }

  {
    const text = 'export { AB } from "specifier";\nwithin({ CD: 1 });';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), ';\nwithin({ CD: 1 });');
  }

  {
    const text = "export { AB } from './a.mjs'\nassert\n{ CD(); }";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), '\nassert\n{ CD(); }');
  }

  {
    const text = "export { AB, CD } from './data.json' with { type: 'json' };";
    const once = removeExport(getOpts(text, 'CD'));
    assert.deepEqual(removeExport(getOpts(once, 'AB')), ';');
  }
});

test('Keep a specifier named `type` when the specifier after it is removed', () => {
  {
    const text = 'export { type, AB };';
    assert.deepEqual(removeExport(getOpts(text, 'AB')), 'export { type,  };');
  }

  {
    const text = "export { type, AB } from 'specifier';";
    assert.deepEqual(removeExport(getOpts(text, 'AB')), "export { type,  } from 'specifier';");
  }
});

test('Keep the module marker in a file that starts with a byte order mark', () => {
  assert.equal(
    keepModuleMarker('\uFEFFexport const AB = 1;\n', '\uFEFFconst AB = 1;\n'),
    '\uFEFFconst AB = 1;\n\nexport {};\n'
  );
});

import { buildPart } from '@fixtures/ise-core';
import { compute } from './module.ts';

export const run = () => [buildPart({ name: 'a' }), compute({ scale: 2 })];

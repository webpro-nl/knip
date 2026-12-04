import { aliased } from '@/aliased';
import { bar } from './bar';
import data from './data.json';
import { esm } from './esm.js';
import { foo } from './foo';
import { plain } from './plain';
import { sub } from './sub';

export const result = [foo, bar, plain, sub, esm, data, aliased];

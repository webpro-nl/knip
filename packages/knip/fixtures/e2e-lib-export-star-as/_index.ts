import * as Lib from '@fixtures/e2e-lib-export-star-as';
import { greet, type Greeting } from '@fixtures/e2e-lib-export-star-as/utils';

export const a: Greeting = greet('world');
export const b: Lib.Greeting = Lib.Utils.greet('hello');
a;
b;

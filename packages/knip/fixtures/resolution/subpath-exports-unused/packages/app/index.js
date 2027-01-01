import { used } from '@fixtures/lib';
import { feature } from '@fixtures/lib/feature';
import { a } from '@fixtures/lib/patterns/a';
import { aliased } from 'lib-alias/aliased';

/** @type {import('@fixtures/lib/feature').Options} */
const options = { feature };
used(options, a, aliased);

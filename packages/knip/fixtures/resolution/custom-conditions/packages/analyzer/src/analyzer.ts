import { format as wave } from '#formats/wave';
import { format as traversal } from '#formats/../src/wave';
import tuning from '#tuning';
import type { Description } from '#metadata';
import '#metadata';
import defaults, * as Metadata from '#metadata';
import { keywords } from '#metadata';
import legacy = require('#metadata');

const metadata = await import('#metadata');
const { authors, ...rest } = await import('#metadata');

defaults[wave()];
[Metadata];
keywords[0];
metadata.version;
authors[0];
rest.license;
(await import('#metadata')).homepage;
legacy[wave()];

export const analyze = (): Description => `${wave()}${traversal()}@${tuning.concertPitch}`;

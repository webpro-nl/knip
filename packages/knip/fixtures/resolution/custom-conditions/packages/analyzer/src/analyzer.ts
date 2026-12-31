import { format as wave } from '#formats/wave';
import { format as traversal } from '#formats/../src/wave';
import tuning from '#tuning';
import type { Description } from '#metadata';
import '#metadata';

export const analyze = (): Description => `${wave()}${traversal()}@${tuning.concertPitch}`;

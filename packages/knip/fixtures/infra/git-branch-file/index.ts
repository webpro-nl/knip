import head from './.git/HEAD' with { type: 'file' };
import headLog from './.git/logs/HEAD' with { type: 'file' };

export const main = { head, headLog };

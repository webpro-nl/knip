import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';

// https://pubs.opengroup.org/onlinepubs/9799919799/utilities/xargs.html
// https://www.gnu.org/software/findutils/manual/html_node/find_html/xargs-options.html

const title = 'xargs';

const isOptionWithValue = /^-[0rt]*[ILPdn]$/;

const args: Args = {
  fromArgs: (_, args) => {
    let index = 0;
    while (args[index]?.startsWith('-')) index += isOptionWithValue.test(args[index]) ? 2 : 1;
    return args.slice(index);
  },
};

const plugin: Plugin = {
  title,
  args,
};

export default plugin;

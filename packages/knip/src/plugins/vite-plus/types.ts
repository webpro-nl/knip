import type { LintStagedConfig } from '../lint-staged/types.ts';
import type { Options as TsdownOptions } from '../tsdown/types.ts';

type Command = string | string[];

type Task = {
  command: Command;
};

export type VitePlusConfig = {
  pack?: TsdownOptions | TsdownOptions[];
  run?: {
    tasks?: Record<string, Task | Command>;
  };
  staged?: LintStagedConfig;
};

type Script = string | string[];

export type RunType = 'staged' | 'unstaged' | 'diff';

type EntryFn = (api: { filenames: string[]; type: RunType }) => Script | Promise<Script>;

type Entry = Script | EntryFn;

type Config = Record<string, Entry>;

export type NanoStagedConfig = Config | EntryFn;

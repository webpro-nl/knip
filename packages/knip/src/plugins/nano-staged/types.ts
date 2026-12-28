type Script = string | string[];

type EntryFn = (api: { filenames: string[] }) => Script | Promise<Script>;

type Entry = Script | EntryFn;

type Config = Record<string, Entry>;

export type NanoStagedConfig = Config | EntryFn;

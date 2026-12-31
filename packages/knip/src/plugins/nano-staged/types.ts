type Script = string | string[];

type EntryFunction = (api: { filenames: string[] }) => Script | Promise<Script>;

type Entry = Script | EntryFunction;

type Config = Record<string, Entry>;

export type NanoStagedConfig = Config | EntryFunction;

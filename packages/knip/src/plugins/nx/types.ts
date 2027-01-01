interface NxCommandOptions {
  command?: string | string[];
  commands?: Array<string | { command: string }>;
  cwd?: string;
}

export interface NxProjectConfiguration {
  targets?: {
    [targetName: string]: {
      command?: string | string[];
      executor?: string;
      configurations?: { [name: string]: NxCommandOptions };
      options?: NxCommandOptions & {
        eslintConfig?: string;
        jestConfig?: string;
        karmaConfig?: string;
        tsConfig?: string;
        vitestConfig?: string;
        webpackConfig?: string;
      };
    };
  };
}

type NxCollectionEntry =
  | string
  | {
      factory?: string;
      implementation?: string;
      batchImplementation?: string;
      hasher?: string;
    };

type NxCollectionEntries = Record<string, NxCollectionEntry>;

export interface NxCollection {
  extends?: string[];
  generators?: NxCollectionEntries;
  schematics?: NxCollectionEntries;
  executors?: NxCollectionEntries;
  builders?: NxCollectionEntries;
}

export interface NxConfigRoot {
  plugins?: Array<
    | string
    | {
        plugin: string;
      }
  >;
  generators?: Record<string, unknown>;
  targetDefaults?: Record<string, unknown>;
}

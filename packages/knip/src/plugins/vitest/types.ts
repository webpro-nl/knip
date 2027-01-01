import type { OxlintConfig } from '../oxlint/types.ts';
import type { VitePlusConfig } from '../vite-plus/types.ts';

interface Alias {
  find: string | RegExp;
  replacement: string;
  customResolver?: any;
}

export type AliasOptions = readonly Alias[] | { [find: string]: string };

interface VitestConfig {
  test: {
    include: string[];
    benchmark?: {
      include?: string[];
    };
    browser?: {
      enabled?: boolean;
      testerHtmlPath?: string;
      instances?: { testerHtmlPath?: string; setupFiles?: string | string[]; include?: string[] }[];
    };
    coverage?: {
      enabled?: boolean;
      provider: string;
      customProviderModule?: string;
    };
    root?: string;
    dir?: string;
    diff?: string | Record<string, unknown>;
    environment?: string;
    globalSetup?: string | string[];
    reporters?: (string | [string, unknown] | unknown)[];
    runner?: string;
    setupFiles?: string | string[];
    snapshotEnvironment?: string;
    snapshotSerializers?: string[];
    typecheck?: {
      checker?: string;
      include?: string[];
    };
    workspace?: (ViteConfig & { test: VitestConfig['test'] & { workspace: never } })[];
    projects?: (string | VitestProject)[];
    alias?: AliasOptions;
  };
}

type InputOption = string | string[] | { [entryAlias: string]: string | string[] };

interface BuildOptions {
  rolldownOptions?: {
    input?: InputOption;
  };
  rollupOptions?: {
    input?: InputOption;
  };
  lib?: {
    entry: InputOption;
  };
  ssr?: boolean | string;
}

interface EnvironmentResolveOptions {
  dedupe?: string[];
  external?: string[] | true;
  extensions?: string[];
}

interface EnvironmentOptions {
  input?: InputOption;
  resolve?: EnvironmentResolveOptions;
  optimizeDeps?: {
    include?: string[];
  };
  build?: BuildOptions;
}

export interface ViteConfig extends VitestConfig, VitePlusConfig, EnvironmentOptions {
  lint?: OxlintConfig;
  extends?: string | true;
  root?: string;
  publicDir?: string | false;
  plugins?: unknown[];
  environments?: Record<string, EnvironmentOptions>;
  ssr?: {
    external?: (string | RegExp)[] | true;
  };
  resolve?: EnvironmentResolveOptions & {
    alias?: AliasOptions;
  };
  css?: {
    preprocessorOptions?: {
      scss?: { additionalData?: unknown; loadPaths?: string[] };
    };
  };
}

export interface ConfigEnv {
  command: 'serve' | 'build';
  mode: string;
  isSsrBuild?: boolean | undefined;
  ssrBuild?: boolean | undefined;
  isPreview?: boolean | undefined;
}

export type ViteConfigOrFn =
  | ViteConfig
  | ((options: ConfigEnv) => ViteConfig)
  | ((options: ConfigEnv) => Promise<ViteConfig>);

export type VitestProjectConfig = ViteConfig & { test: VitestConfig['test'] & { projects: never } };

export type VitestProject =
  | VitestProjectConfig
  | Promise<VitestProjectConfig>
  | ((options: ConfigEnv) => VitestProjectConfig | Promise<VitestProjectConfig>);

export type VitestWorkspaceConfig = (string | ViteConfig)[];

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
      instances?: { testerHtmlPath?: string }[];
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
    snapshotSerializers?: string[];
    typecheck?: {
      checker?: string;
    };
    workspace?: (ViteConfig & { test: VitestConfig['test'] & { workspace: never } })[];
    projects?: (string | VitestProject)[];
    alias?: AliasOptions;
  };
}

interface BuildOptions {
  rolldownOptions?: {
    input?: string | string[] | { [entryAlias: string]: string | string[] };
  };
  rollupOptions?: {
    input?: string | string[] | { [entryAlias: string]: string | string[] };
  };
  lib?: {
    entry: string | string[] | { [entryAlias: string]: string | string[] };
  };
  ssr?: boolean | string;
}

export interface ViteConfig extends VitestConfig, VitePlusConfig {
  lint?: OxlintConfig;
  extends?: string | true;
  root?: string;
  publicDir?: string | false;
  plugins?: unknown[];
  build?: BuildOptions;
  environments?: Record<string, { build?: BuildOptions }>;
  optimizeDeps?: {
    include?: string[];
  };
  ssr?: {
    external?: (string | RegExp)[] | true;
  };
  resolve?: {
    alias?: AliasOptions;
    dedupe?: string[];
    extensions?: string[];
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

type NuxtLayer = string | [string, unknown?] | { source: string };

export interface NuxtConfig {
  srcDir?: string;
  buildDir?: string;
  serverDir?: string;
  dir?: {
    pages?: string;
    layouts?: string;
    middleware?: string;
    plugins?: string;
    shared?: string;
  };
  modules?: Array<string | ((inlineOptions: any, nuxt: any) => any) | [string, Record<string, any>]>;
  imports?: {
    autoImport?: boolean;
    dirs?: string[];
  };
  plugins?: Array<string | { src: string; mode?: string }>;
  extends?: NuxtLayer | NuxtLayer[];
  components?: Array<string | { path: string }> | { dirs?: Array<string | { path: string }> };
  css?: string[];
  serverHandlers?: Array<{ route?: string; handler: string }>;
  alias?: Record<string, string>;
  typescript?: { typeCheck?: boolean | 'build' | 'dev' };
  $production?: NuxtConfig;
  $development?: NuxtConfig;
  $test?: NuxtConfig;
  $env?: Record<string, NuxtConfig>;
}

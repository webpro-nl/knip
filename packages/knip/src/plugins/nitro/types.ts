export interface NitroConfig {
  srcDir?: string;
  serverDir?: string | boolean;
  apiDir?: string;
  routesDir?: string;
  serverEntry?: string;
  errorHandler?: string | string[];
  handlers?: Array<{ route?: string; handler: string }>;
  plugins?: string[];
  modules?: Array<string | ((inlineOptions: any, nitro: any) => any) | [string, Record<string, any>]>;
}

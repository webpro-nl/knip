export interface MochaConfig {
  exclude?: string | string[];
  extension?: string | string[];
  file?: string | string[];
  ignore?: string | string[];
  import?: string | string[];
  loader?: string | string[];
  'node-option'?: string | string[];
  recursive?: boolean;
  reporter?: string;
  require?: string | string[];
  spec?: string | string[];
}

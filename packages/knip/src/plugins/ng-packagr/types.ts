interface AssetPattern {
  glob: string;
  input: string;
  output: string;
  ignore?: string[];
}

export interface NgPackageConfig {
  lib?: { entryFile?: string };
  assets?: (string | AssetPattern)[];
}

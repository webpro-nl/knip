interface AssetPattern {
  glob: string;
  input: string;
  output: string;
  ignore?: string[];
}

export interface NgPackageConfig {
  assets?: (string | AssetPattern)[];
}

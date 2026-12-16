interface BaseStyleLintConfig {
  customSyntax?: string;
  extends?: string | string[];
  plugins?: string | BaseStyleLintConfig | (string | BaseStyleLintConfig)[];
  processors?: string | (string | [string, unknown])[];
}

export interface StyleLintConfig extends BaseStyleLintConfig {
  overrides?: BaseStyleLintConfig[];
}

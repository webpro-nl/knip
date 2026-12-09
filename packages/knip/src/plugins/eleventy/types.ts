import type { DummyEleventyConfig } from './helpers.ts';

export type EleventyConfig = {
  dir?: {
    input?: string;
    output?: string;
    includes?: string;
    layouts?: string;
    data?: string;
  };
  templateFormats?: string | string[];
};

type ExportedConfig = { config?: EleventyConfig };

export type EleventyConfigOrFn =
  | (Partial<EleventyConfig> & ExportedConfig)
  | (((arg: DummyEleventyConfig) => Promise<Partial<EleventyConfig>>) & ExportedConfig);

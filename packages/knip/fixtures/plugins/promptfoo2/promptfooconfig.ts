import type { UnifiedConfig } from 'promptfoo';
import { prompts } from './prompts.ts';

const config: Partial<UnifiedConfig> = {
  prompts,
  providers: ['file://provider.ts'],
};

export default config;

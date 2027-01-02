import { makePart } from './part.ts';

export interface ModuleConfig {
  name: string;
}

export function buildPart(config: ModuleConfig) {
  return makePart({ label: config.name });
}

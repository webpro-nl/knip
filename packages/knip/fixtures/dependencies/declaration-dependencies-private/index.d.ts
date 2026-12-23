import type { AmbientShim } from 'ambient-shim';
import { Document } from 'yaml';

declare global {
  const shim: AmbientShim;
  const config: Document;
}

export {};

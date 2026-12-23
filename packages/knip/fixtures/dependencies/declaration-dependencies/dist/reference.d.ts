import 'path-public';
import type { Document } from 'yaml';

declare global {
  type Settings = Document;
}

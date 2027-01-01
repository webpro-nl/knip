import type { GenerateOptions } from 'eslint-doc-generator';
import { formatMarkdown } from './scripts/format-markdown.ts';

export default {
  postprocess: formatMarkdown,
} satisfies GenerateOptions;

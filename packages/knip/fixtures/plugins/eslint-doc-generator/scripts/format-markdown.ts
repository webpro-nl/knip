import { format } from 'prettier';

export const formatMarkdown = (content: string) => format(content, { parser: 'markdown' });

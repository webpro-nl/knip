import { markdownAutoImportCompiler, stripCode } from '../_vue/auto-import.ts';

const commentMatcher = /<!--[\s\S]*?-->/g;
const snippetMatcher = /^[ \t]*<<<[ \t]*([^\s#{<]+\.[cm]?[jt]sx?)(?=[\s#{]|$)/gm;

const compiler = (text: string, path: string) => {
  const source = text.replace(commentMatcher, '');
  const code = [markdownAutoImportCompiler(source, path)];
  for (const [, specifier] of stripCode(source).matchAll(snippetMatcher)) {
    const id = specifier.startsWith('@/') || specifier.startsWith('.') ? specifier : `./${specifier}`;
    code.push(`export * from '${id}'`);
  }
  return code.join(';\n');
};

export default compiler;

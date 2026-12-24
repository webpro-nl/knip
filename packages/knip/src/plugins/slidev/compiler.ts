import { basename, dirname } from '../../util/path.ts';
import { markdownAutoImportCompiler, stripCode } from '../_vue/auto-import.ts';

const commentMatcher = /<!--[\s\S]*?-->/g;
const snippetMatcher = /^[ \t]*<<<[ \t]*([^\s#{<]+\.[cm]?[jt]sx?)(?=[\s#{]|$)/gm;

const compiler = (text: string, path: string) => {
  const source = text.replace(commentMatcher, '');
  const code = [markdownAutoImportCompiler(source, path)];
  const root = basename(dirname(path)) === 'pages' ? '../' : '';
  for (const [, specifier] of stripCode(source).matchAll(snippetMatcher)) {
    code.push(`export * from './${specifier.replace(/^@\//, root)}'`);
  }
  return code.join(';\n');
};

export default compiler;

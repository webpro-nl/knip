import { fencedCodeBlockMatcher, importsWithinFrontmatter, inlineCodeMatcher } from '../../compilers/compilers.ts';

// Fields in frontmatter that could contain imports
const frontmatterImportFields = ['layout'];

const mdxImportMatcher = /(?<![.\w$#])import\s*\(\s*['"][^'"]+['"][^)]*\)|^import\b(?!\s*[.(])[^'"]+['"][^'"]+['"]/gm;

const compiler = (text: string) => {
  const frontmatterImports = importsWithinFrontmatter(text, frontmatterImportFields);
  if (!text.includes('import')) return frontmatterImports;

  const imports: string[] = [];
  const source = text.replace(fencedCodeBlockMatcher, '').replace(inlineCodeMatcher, '');
  let match: RegExpExecArray | null;
  mdxImportMatcher.lastIndex = 0;
  while ((match = mdxImportMatcher.exec(source))) imports.push(match[0]);
  if (frontmatterImports) imports.push(frontmatterImports);
  return imports.join('\n');
};

export default compiler;

import type { CompilerSync } from './types.ts';

// The closing fence is at least as long as the opening one; a block without one runs to the end
export const fencedCodeBlockMatcher = /^[^`~\n]*(`{3,}|~{3,})[^`\n]*\n[\s\S]*?(?:^[ \t>]*\1[`~]*[ \t]*$|(?![\s\S]))/gm;
export const inlineCodeMatcher = /(`+)[^`]+\1/g;

// Match <script> blocks, capturing attributes (1) and body (2).
// Tag-attribute scan allows `>` inside quoted attribute values (e.g. Vue `generic="T extends F<X>"`).
export const scriptExtractor = /<script(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)(?<!\/)>([\s\S]*?)<\/script>/gi;
export const styleExtractor = /<style(?![\w-])((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/style>/gi;
// Lightweight extraction: tags inside template attribute values also match, character references in src aren't decoded
export const srcBlockMatcher =
  /<!--[\s\S]*?-->|<(script|style)(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>[\s\S]*?<\/\1\s*>)/g;
const langAttrMatcher = /\blang\s*=\s*["']([^"']+)["']/i;
const blockCommentMatcher = /\/\*[\s\S]*?\*\//g;
const lineCommentMatcher = /^[ \t]*\/\/.*$/gm;
export const importMatcher =
  /(?<![.\w$#])import\b(?!\s*\.)(?:\s*\(\s*['"][^'"]+['"][^)]*\)|(?!\s*\()[^'"]+['"][^'"]+['"])/g;

export const collectImports: CompilerSync = text => {
  if (!text.includes('import')) return '';
  const imports: string[] = [];
  importMatcher.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = importMatcher.exec(text))) imports.push(match[0]);
  return imports.join('\n');
};

export const importsWithinScripts: CompilerSync = (text: string) => {
  const scripts = [];
  scriptExtractor.lastIndex = 0;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = scriptExtractor.exec(text))) {
    const scriptBody = scriptMatch[2];
    const body = scriptBody.replace(blockCommentMatcher, '').replace(lineCommentMatcher, '');
    let importMatch: RegExpExecArray | null;
    importMatcher.lastIndex = 0;
    while ((importMatch = importMatcher.exec(body))) scripts.push(importMatch[0]);
  }
  return scripts.join(';\n');
};

export const scriptBodies: CompilerSync = (text: string) => {
  const scripts = [];
  scriptExtractor.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = scriptExtractor.exec(text))) {
    const body = match[2];
    if (body) scripts.push(body);
  }
  return scripts.join(';\n');
};

const defaultExportMatcher = /\bexport\s+default\b/;
// A component is the default export of its module, also when its script has none; the tag keeps it out of the report
export const withDefaultExport = (code: string) =>
  defaultExportMatcher.test(code) ? code : `${code}\n/** @public */ export default {};`;

export const getStyleLang = (attrs: string) => attrs.match(langAttrMatcher)?.[1]?.toLowerCase();

// Extract paths as imports from frontmatter for given keys (e.g., 'layout')
export const frontmatterMatcher = /^---\r?\n([\s\S]*?)\r?\n---/;
export const importsWithinFrontmatter = (text: string, keys: string[] = []) => {
  const frontmatter = text.match(frontmatterMatcher)?.[1];
  if (!frontmatter) return '';

  const imports = keys.flatMap(key => {
    const valueMatcher = new RegExp(`^${key}:[ \\t]*(?:["']([^"']+)["']|([^"'\\s]*/[^"'\\s]+))`, 'im');
    const match = frontmatter.match(valueMatcher);
    const specifier = match?.[1] ?? match?.[2];
    return specifier ? [`import ${key} from "${specifier}";`] : [];
  });
  return imports.join('\n');
};

import { getUrlSpecifier, isScopedPackage, isTildePackage, splitSpec } from './shared.ts';
import type { CompilerSync } from './types.ts';
import { hasUrlScheme } from '../util/url.ts';

// https://sass-lang.com/documentation/at-rules/

const dependencies = ['sass', 'sass-embedded', 'node-sass'];

const doubleQuotedString = /"(?:\\(?:\r\n|[\s\S]|$)|[^"\\\r\n\f])*(?:"|[\r\n\f]|$)/;
const singleQuotedString = /'(?:\\(?:\r\n|[\s\S]|$)|[^'\\\r\n\f])*(?:'|[\r\n\f]|$)/;
const blockComment = /\/\*[\s\S]*?(?:\*\/|$)/;
const lineComment = /\/\/[^\r\n]*(?:[\r\n]|$)/;
const moduleRule = /@(?:use|import|forward)\s+/;
const loadCssCall = /@include\s+(?:[\w-]+\.)?load-css\(\s*/;
const moduleUrl = /['"](pkg:)?([^'"]+)['"](?!\s*\+)/;
const urlFunction = /url\(\s*(?:["']([^"'\r\n]*)["']|([^'")\s]+))\s*\)/;

const dependencyMatcher = new RegExp(
  [
    doubleQuotedString.source,
    singleQuotedString.source,
    blockComment.source,
    lineComment.source,
    `(?:${moduleRule.source}|${loadCssCall.source})${moduleUrl.source}`,
    urlFunction.source,
  ].join('|'),
  'g'
);

const candidates = (specifier: string): string[] => {
  const { dir, name } = splitSpec(specifier);
  const hasExt = name.endsWith('.scss') || name.endsWith('.sass') || name.endsWith('.css');
  const bases = hasExt ? [name] : [`${name}.scss`, `${name}.sass`];
  const out: string[] = [];
  for (const base of bases) {
    out.push(`${dir}/${base}`);
    if (!name.startsWith('_')) out.push(`${dir}/_${base}`);
  }
  if (!hasExt)
    for (const ext of ['scss', 'sass']) out.push(`${dir}/${name}/_index.${ext}`, `${dir}/${name}/index.${ext}`);
  return out;
};

export const getImportSpecifiers = (text: string): string[] => {
  if (!text.includes('@use') && !text.includes('@import') && !text.includes('@forward') && !text.includes('url('))
    return [];
  const out: string[] = [];
  let importEnd = 0;
  let match: RegExpExecArray | null;
  dependencyMatcher.lastIndex = 0;
  while ((match = dependencyMatcher.exec(text))) {
    const isListed = importEnd > 0 && !/[^\s,]/.test(text.slice(importEnd, match.index));
    importEnd = isListed || match[0].startsWith('@import') ? dependencyMatcher.lastIndex : 0;
    const url = match[3] ?? match[4];
    if (url !== undefined) {
      const spec = getUrlSpecifier(url);
      if (spec) out.push(spec);
      continue;
    }
    let spec = match[2] ?? (isListed && /^['"]/.test(match[0]) ? match[0].slice(1, -1) : undefined);
    if (!spec || spec.startsWith('//') || hasUrlScheme(spec) || spec.includes('#{')) continue;
    let isBare = Boolean(match[1]) || isScopedPackage(spec);
    if (isTildePackage(spec)) {
      spec = spec.slice(1);
      isBare = true;
    }
    if (isBare) out.push(spec);
    else for (const s of candidates(spec)) out.push(s);
  }
  return out;
};

export const compiler: CompilerSync = text => {
  const out: string[] = [];
  let i = 0;
  for (const spec of getImportSpecifiers(text)) out.push(`import _$${i++} from '${spec}';`);
  return out.join('\n');
};

export default { dependencies, compiler };

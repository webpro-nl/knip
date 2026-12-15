import type { RegisterCompilers } from '../types/config.ts';
import { hasUrlScheme } from '../util/url.ts';
import type { CompilerSync } from './types.ts';

// https://vite.dev/guide/features#html
// https://bun.com/docs/bundler/html-static
// https://parceljs.org/languages/html/
const tagEnd = /(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/.source;
const rawTextElement = String.raw`<(script|style|title|textarea|iframe|xmp|noembed|noframes)${tagEnd}(.*?)(?:</\1\s*>|$)`;
const tagMatcher = new RegExp(String.raw`<!--(?:>|.*?-->)|${rawTextElement}|<([a-z][^\s/>]*)${tagEnd}`, 'gis');
const attrMatcher = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

const referenceMatcher = /&(?:#(\d+);?|#[xX]([\da-fA-F]+);?|(amp|lt|gt|quot|apos);)/g;
const namedReferences: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const stylesheetMatcher = /\.(?:css|less|sass|scss|styl|stylus|pcss|postcss|sss)(?:$|[?#])/i;

const decodeReference = (_: string, decimal?: string, hex?: string, name?: string) => {
  if (name) return namedReferences[name];
  const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
};

const toSpecifier = (url: string) => {
  if (!url || url.startsWith('//') || hasUrlScheme(url)) return;
  const path = url.split(/[?#]/, 1)[0];
  if (!path) return;
  return JSON.stringify(path[0] === '/' || path.startsWith('./') || path.startsWith('../') ? path : `./${path}`);
};

const compiler: CompilerSync = html => {
  const statements: string[] = [];
  for (const [, rawTag, rawAttrs, text, tag, tagAttrs] of html.matchAll(tagMatcher)) {
    const name = (rawTag ?? tag)?.toLowerCase();
    if (name !== 'link' && name !== 'script') continue;

    const attrs = new Map<string, string>();
    for (const [, key, double, single, unquoted] of (rawAttrs ?? tagAttrs).matchAll(attrMatcher)) {
      const attr = key.toLowerCase();
      if (attrs.has(attr)) continue;
      const value = double ?? single ?? unquoted ?? '';
      attrs.set(attr, value.includes('&') ? value.replace(referenceMatcher, decodeReference) : value);
    }

    // An oddly specific bail-out, let's accept it.
    if (attrs.has('vite-ignore')) continue;

    if (name === 'link') {
      try {
        const href = decodeURI(attrs.get('href') ?? '');
        const specifier = stylesheetMatcher.test(href) && toSpecifier(href);
        if (specifier) statements.push(`import ${specifier}`);
      } catch {}
      continue;
    }

    const specifier = toSpecifier(attrs.get('src') ?? '');
    if (attrs.get('type') === 'module') {
      // Re-exported, so the exports of a module script stay entry exports
      if (specifier) statements.push(`export * from ${specifier}`);
      else if (text) statements.push(text);
    } else if (specifier) {
      // Bun and Parcel bundle a classic script, Vite serves it as is and it may exist at runtime only
      statements.push(`new URL(${specifier}, import.meta.url)`);
    }
  }
  return statements.join(';\n');
};

export const registerHtmlEntryCompiler: RegisterCompilers = ({ registerEntryCompiler }) =>
  registerEntryCompiler({ extension: '.html', compiler });

/** @internal */
export default compiler;

import type { Program } from 'oxc-parser';
import {
  blockCommentMatcher,
  htmlCommentMatcher,
  lineCommentMatcher,
  scriptExtractor,
} from '../../compilers/compilers.ts';
import {
  findImportedCalls,
  findProperty,
  getStringValues,
  resolveObjectArg,
  unwrapExpression,
} from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { isFile, loadFile } from '../../util/fs.ts';
import { type Input, toEntryPath } from '../../util/input.ts';
import { dirname, isInternal, join, toAbsolute } from '../../util/path.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import { toProviderInput } from '../mdx/index.ts';

const babelPluginSources = ['@rolldown/plugin-babel', '@vitejs/plugin-react', 'vite-plugin-babel'];

const isBabelWrappingPlugin = (path: string) =>
  babelPluginSources.some(source => path === source || path.startsWith(`${source}/`));

export const getBabelInputs = (program: Program): Input[] => {
  const inputs: Input[] = [];
  for (const call of findImportedCalls(program, isBabelWrappingPlugin)) {
    const options = call.arguments?.[0];
    const plugins: string[] = [];
    const presets: string[] = [];
    for (const config of [options, findProperty(options, 'babel'), findProperty(options, 'babelConfig')]) {
      plugins.push(...getStringValues(findProperty(config, 'plugins')));
      presets.push(...getStringValues(findProperty(config, 'presets')));
    }
    inputs.push(...getDependenciesFromConfig({ plugins, presets }));
  }
  return inputs;
};

export const getMdxInputs = (program: Program, dir: string): Input[] => {
  const inputs: Input[] = [];
  for (const call of findImportedCalls(program, '@mdx-js/rollup')) {
    const provider = getStringValue(findProperty(call.arguments?.[0], 'providerImportSource'));
    if (provider && !isInternal(provider)) inputs.push(toProviderInput(provider, dir));
  }
  return inputs;
};

const moduleTypePattern = /\btype\s*=\s*["']?module["']?/i;

const srcAttrPattern = /\bsrc\s*=\s*["']([^"']+)["']/i;

const importSpecPattern = /\bimport\b(?:\s*\(\s*|(?:[\w$*,{}\s]*\bfrom\b)?\s*)(['"])([^'"]+)\1/g;

const isFilePath = (specifier: string) =>
  specifier.startsWith('/') || specifier.startsWith('./') || specifier.startsWith('../');

const linkExtractor = /<link(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;

const hrefAttrPattern = /(?:^|\s)href\s*=\s*["']([^"']+)["']/i;

const cssRequestPattern = /\.(?:css|less|sass|scss|styl|stylus|pcss|postcss|sss)(?:$|[?#])/i;

const isExternalUrl = (url: string) => !url || /^(?:[\w+.-]+:|\/\/)/.test(url);

const getPublicFile = (src: string, publicDir?: string) => {
  if (!publicDir || !src.startsWith('/')) return;
  const publicPath = join(publicDir, src.split(/[?#]/, 1)[0]);
  if (publicPath.startsWith(join(publicDir, '/')) && isFile(publicPath)) return publicPath;
};

const getScriptSources = (html: string, htmlDir: string, rootDir: string, publicDir?: string): string[] => {
  const sources: string[] = [];
  const resolveSource = (src: string) => (src.startsWith('/') ? join(rootDir, src) : toAbsolute(src, htmlDir));

  for (const [, attrs] of html.matchAll(linkExtractor)) {
    const href = attrs.match(hrefAttrPattern)?.[1].trim();
    if (!href || isExternalUrl(href) || !cssRequestPattern.test(href)) continue;
    sources.push(getPublicFile(href, publicDir) ?? resolveSource(href.split(/[?#]/, 1)[0]));
  }

  for (const [, attrs, body] of html.matchAll(scriptExtractor)) {
    const srcMatch = attrs.match(srcAttrPattern);
    if (srcMatch) {
      const src = srcMatch[1].trim();
      if (isExternalUrl(src)) continue;
      const publicPath = getPublicFile(src, publicDir);
      if (publicPath) sources.push(publicPath);
      else if (moduleTypePattern.test(attrs)) sources.push(resolveSource(src));
      continue;
    }

    if (moduleTypePattern.test(attrs) && body) {
      const code = body.replace(blockCommentMatcher, '').replace(lineCommentMatcher, '');
      for (const importMatch of code.matchAll(importSpecPattern)) {
        const specifier = importMatch[2];
        if (isFilePath(specifier)) sources.push(resolveSource(specifier));
      }
    }
  }

  return sources;
};

export const getHtmlScriptEntries = async (
  htmlPath: string,
  rootDir = dirname(htmlPath),
  publicDir?: string
): Promise<Input[]> => {
  if (!isFile(htmlPath)) return [];

  const html = (await loadFile(htmlPath)).replace(htmlCommentMatcher, '');
  return getScriptSources(html, dirname(htmlPath), rootDir, publicDir).map(src =>
    toEntryPath(src, { production: true })
  );
};

export const getIndexHtmlEntries = (rootDir: string, publicDir?: string): Promise<Input[]> =>
  getHtmlScriptEntries(join(rootDir, 'index.html'), rootDir, publicDir);

export const getVitePluginDirs = (program: Program, specifiers: string[], key: string): string[] | undefined => {
  let dirs: string[] | undefined;
  for (const call of findImportedCalls(program, specifiers)) {
    const value = findProperty(call.arguments?.[0], key);
    if (!value) continue;
    const collected: string[] = [];
    const single = getStringValue(value);
    if (single !== undefined) collected.push(single);
    else if (value.type === 'ArrayExpression') {
      for (const element of value.elements ?? []) {
        const str = getStringValue(element);
        if (str !== undefined) collected.push(str);
        else if (element?.type === 'ObjectExpression') {
          const dir = getStringValue(findProperty(element, 'dir'));
          if (dir !== undefined) collected.push(dir);
        }
      }
    }
    if (collected.length > 0) dirs = collected;
  }
  return dirs;
};

export const getViteRoot = (program: Program, cwd: string): string => {
  for (const node of program.body) {
    if (node.type !== 'ExportDefaultDeclaration') continue;
    const declaration = unwrapExpression(node.declaration);
    const arg = declaration.type === 'CallExpression' ? declaration.arguments[0] : declaration;
    const config = resolveObjectArg(arg && arg.type !== 'SpreadElement' ? unwrapExpression(arg) : undefined);
    return toAbsolute(getStringValue(findProperty(config, 'root')) ?? '.', cwd);
  }
  return cwd;
};

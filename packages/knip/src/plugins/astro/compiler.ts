import { attributeMatcher, frontmatterMatcher, scriptBodies, srcBlockMatcher } from '../../compilers/compilers.ts';
import { stylePreprocessorImports } from '../../compilers/style-preprocessors.ts';

const propsDeclMatcher = /(?:^|[\s;])(?:interface|type)\s+Props\b/;

const getBundledScriptSrc = (attrs: string) => {
  let src: string | undefined;
  for (const [, name, double, single, unquoted] of attrs.matchAll(attributeMatcher)) {
    if (name !== 'src') return;
    src = double ?? single ?? unquoted;
  }
  return src;
};

const compiler = (text: string, path: string) => {
  let out = '';
  let template = text;

  const frontmatter = text.match(frontmatterMatcher);
  if (frontmatter) {
    template = text.slice(frontmatter[0].length);
    let fm = frontmatter[1];
    if (fm) {
      if (propsDeclMatcher.test(fm) && text.includes('Astro.props')) fm += '\ntype __knip_astro_props = Props;';
      out = fm;
    }
  }

  const scriptContent = scriptBodies(template, path);
  if (scriptContent) out = out ? `${out}\n${scriptContent}` : scriptContent;

  for (const [, tag, attrs] of template.matchAll(srcBlockMatcher)) {
    if (tag !== 'script') continue;
    const src = getBundledScriptSrc(attrs);
    if (!src || src.startsWith('//')) continue;
    const statement = `import ${JSON.stringify(src)};`;
    out = out ? `${out}\n${statement}` : statement;
  }

  const styleImports = stylePreprocessorImports(template, path);
  if (styleImports) out = out ? `${out}\n${styleImports}` : styleImports;

  return out;
};

export default compiler;

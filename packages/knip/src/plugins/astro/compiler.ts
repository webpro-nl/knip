import { frontmatterMatcher, scriptBodies } from '../../compilers/compilers.ts';
import { stylePreprocessorImports } from '../../compilers/style-preprocessors.ts';

const propsDeclMatcher = /(?:^|[\s;])(?:interface|type)\s+Props\b/;

const bundledScriptSrcMatcher = /<script\s+src\s*=\s*(["'])([^"']+)\1\s*\/?>/gi;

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

  for (const [, , src] of template.matchAll(bundledScriptSrcMatcher)) {
    if (src.startsWith('//')) continue;
    const statement = `import ${JSON.stringify(src)};`;
    out = out ? `${out}\n${statement}` : statement;
  }

  const styleImports = stylePreprocessorImports(template, path);
  if (styleImports) out = out ? `${out}\n${styleImports}` : styleImports;

  return out;
};

export default compiler;

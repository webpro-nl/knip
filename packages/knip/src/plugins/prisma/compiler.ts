const generatorMatcher = /^[ \t]*generator\s+\w+\s*\{([^}]*)\}/gm;
const providerMatcher = /^\s*provider\s*=\s*"([^"]+)"/m;

const compiler = (text: string, hasPrismaClient: boolean) => {
  if (!text.includes('generator')) return '';
  const imports = [];
  let match: RegExpExecArray | null;

  generatorMatcher.lastIndex = 0;
  while ((match = generatorMatcher.exec(text))) {
    const provider = providerMatcher.exec(match[1])?.[1];
    if (provider === 'prisma-client') continue;
    if (provider === 'prisma-client-js') {
      if (hasPrismaClient) imports.push("import '@prisma/client';");
    } else if (provider?.includes(' ')) {
      imports.push(`$\`${provider}\`;`);
    } else if (provider) {
      imports.push(`import '${provider}';`);
    }
  }

  return imports.join('\n');
};

export default compiler;

const url = /\s(?:href|src|data-href)=["']([^"']+)["']/g;

export default {
  compilers: {
    html: (text: string) => [...text.matchAll(url)].map(match => `import '${match[1]}';`).join('\n'),
  },
};

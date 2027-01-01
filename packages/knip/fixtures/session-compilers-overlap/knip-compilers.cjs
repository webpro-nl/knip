module.exports = {
  entry: ['index.ts'],
  project: ['*.ts', '*.foo'],
  compilers: {
    foo: async text => {
      const name = text.trim();
      if (name === 'invalid') throw new Error('Invalid fruit');
      return `import { fruit } from './${name}.ts'; console.log(fruit);`;
    },
  },
};

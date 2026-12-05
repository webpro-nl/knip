import { defineConfig } from 'hardhat/config';

export default defineConfig({
  paths: {
    tests: {
      nodejs: './spec/node',
      mocha: './spec/mocha',
    },
  },
});

const linters = { staged: 'eslint --fix', unstaged: 'oxlint', diff: 'biome lint' };

export default ({ filenames, type }) => `${linters[type]} ${filenames.join(' ')}`;

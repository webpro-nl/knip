export default ({ filenames }) => `eslint --fix ${filenames.join(' ')}`;

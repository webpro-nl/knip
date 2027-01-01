export default ({ filenames }) => `prettier --write ${filenames.join(' ')}`;

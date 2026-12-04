export default ({ mode }) => ({
  root: mode === 'first' ? 'modes/first' : 'modes/second',
});

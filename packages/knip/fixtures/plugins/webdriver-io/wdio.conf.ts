export const config = {
  specs: ['./test/specs/**/*.ts'],
  suites: {
    smoke: ['./test/smoke/*.ts'],
  },
  reporters: ['junit'],
};

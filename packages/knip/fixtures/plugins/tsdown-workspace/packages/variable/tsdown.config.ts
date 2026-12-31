import { defineConfig, type UserConfig } from 'tsdown';

const shared: UserConfig = {
  publint: true,
};

export default defineConfig([{ ...shared, format: 'esm' }]);

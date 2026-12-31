import { defineConfig } from 'tsdown';

export default defineConfig(({ watch }) => {
  return {
    publint: !watch,
    attw: { enabled: !watch },
  };
});

import type { NextConfig } from 'next';

if (process.cwd()) {
  throw new Error('Failed to load config');
}

const config: NextConfig = {};

export default config;

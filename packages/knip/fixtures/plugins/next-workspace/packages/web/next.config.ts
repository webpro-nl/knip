import path from 'node:path';
import type { NextConfig } from 'next';

const topLevelDir = path.basename(process.cwd());

export default async (): Promise<NextConfig> => {
  const fnDir = path.basename(process.cwd());
  return {
    ...(topLevelDir === 'web' ? { images: { loaderFile: './image-loader.ts' } } : {}),
    ...(fnDir === 'web' ? { cacheHandler: './cache-handler.ts' } : {}),
  };
};

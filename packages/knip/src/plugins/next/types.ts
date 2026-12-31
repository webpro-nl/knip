// https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack

type TurbopackConfig = {
  rules?: Record<string, unknown>;
  resolveAlias?: Record<string, unknown>;
};

type NextConfig = {
  pageExtensions?: string[];
  images?: { loaderFile?: string };
  cacheHandler?: string;
  cacheHandlers?: Record<string, string | undefined>;
  turbopack?: TurbopackConfig;
  experimental?: { turbo?: TurbopackConfig };
};

export type NextConfigModule =
  | NextConfig
  | ((phase: string, context: { defaultConfig: NextConfig }) => NextConfig | Promise<NextConfig>);

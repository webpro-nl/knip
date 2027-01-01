export type LighthouseCiConfig = {
  ci?: {
    collect?: {
      puppeteerScript?: string;
      startServerCommand?: string;
    };
  };
};

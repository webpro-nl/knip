export type CapacitorPlatform = 'android' | 'ios';

export type CapacitorConfig = {
  includePlugins?: string[];
  android?: { path?: string; includePlugins?: string[] };
  ios?: { path?: string; includePlugins?: string[] };
};

export type CapacitorPluginPackage = {
  capacitor?: Partial<Record<CapacitorPlatform, unknown>>;
};

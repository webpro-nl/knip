export interface MoonConfiguration {
  inheritedBy?: Record<string, unknown>;
  tasks?: {
    [taskName: string]: {
      command?: string | string[];
      args?: string | string[];
      script?: string;
    };
  };
}

export type GatsbyPlugin =
  | string
  | { resolve: string; options?: { plugins?: GatsbyPlugin[]; gatsbyRemarkPlugins?: GatsbyPlugin[] } };

export type GatsbyConfig = {
  plugins?: GatsbyPlugin[];
};

export type GatsbyActions = {
  actions: {
    setBabelPlugin: ({ name }: { name: string }) => void;
  };
};

export type GatsbyNode = {
  onCreateBabelConfig: (options: GatsbyActions) => void;
};

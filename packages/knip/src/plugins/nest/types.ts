type NestProject = {
  type?: string;
  entryFile?: string;
  sourceRoot?: string;
};

export type NestConfig = {
  collection?: string;
  entryFile?: string;
  projects?: Record<string, NestProject>;
};

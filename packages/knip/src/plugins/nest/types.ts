type NestProject = {
  type?: string;
  entryFile?: string;
  sourceRoot?: string;
};

export type NestConfig = {
  collection?: string;
  entryFile?: string;
  sourceRoot?: string;
  projects?: Record<string, NestProject>;
};

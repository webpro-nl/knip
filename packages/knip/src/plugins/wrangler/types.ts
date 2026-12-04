export type WranglerConfig = {
  main?: string;
  pages_build_output_dir?: string;
  build?: {
    command?: string;
    cwd?: string;
  };
};

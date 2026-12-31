export type DependencyCruiserConfig = {
  extends?: string | string[];
  options?: {
    parser?: 'acorn' | 'tsc' | 'swc';
  };
};

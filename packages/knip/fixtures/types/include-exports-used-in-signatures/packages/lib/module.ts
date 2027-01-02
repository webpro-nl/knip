export interface ComputeOptions {
  scale: number;
}

export function compute(options: ComputeOptions) {
  return options.scale * 2;
}

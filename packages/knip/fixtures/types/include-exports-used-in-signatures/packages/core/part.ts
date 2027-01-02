export interface PartSpec {
  label: string;
}

export function makePart(spec: PartSpec) {
  return spec.label;
}

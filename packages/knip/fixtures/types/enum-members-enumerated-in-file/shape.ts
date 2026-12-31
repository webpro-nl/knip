export enum Shape {
  Circle = 'circle',
  Square = 'square',
  Triangle = 'triangle',
}

export const getKeys = (Shape: Record<string, string>) => Object.keys(Shape);

export const getValue = (Shape: Record<string, string>, key: string) => Shape[key];

export const getNames = (Shape: Record<string, string>) => {
  const names: string[] = [];
  for (const name in Shape) names.push(name);
  return names;
};

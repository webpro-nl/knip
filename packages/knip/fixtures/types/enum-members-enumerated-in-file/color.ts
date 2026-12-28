export enum Color {
  Red = 'red',
  Green = 'green',
  Blue = 'blue',
}

export const getColorNames = () => {
  const names: string[] = [];
  for (const name in Color) names.push(name);
  return names;
};

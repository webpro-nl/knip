export type Circle = { radius: number };

export type Square = { side: number };

export type Triangle = { base: number; height: number };

export type Hexagon = { side: number };

export type Unused = { sides: number };

export const area = (side: number) => side * side;

export const perimeter = (side: number) => side * 4;

export namespace Util {
  export const staticallyUsed = () => 1;
  export const dynamicallyUsed = () => 2;
  export const thenUsed = () => 3;
  export const nsUsed = () => 4;
  export const unused = () => 5;
}

export enum Mode {
  Used = 1,
  Unused = 2,
}

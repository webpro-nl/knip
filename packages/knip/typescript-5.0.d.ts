interface Array<T> {
  toReversed(): T[];
  toSorted(compareFn?: (a: T, b: T) => number): T[];
}

interface ReadonlyArray<T> {
  toReversed(): T[];
  toSorted(compareFn?: (a: T, b: T) => number): T[];
}

declare module 'fs' {
  function readFileSync(path: PathOrFileDescriptor, options: { encoding: BufferEncoding; flag: OpenMode }): string;
}

declare module 'typescript/sync' {
  export const API: any;
  export type NodeHandle = any;
  export type Project = any;
}

declare module 'typescript/ast' {
  export type Node = any;
  export const getTokenAtPosition: any;
}

declare module 'typescript/ast/is' {
  export const isClassElement: any;
  export const isClassLikeDeclaration: any;
}

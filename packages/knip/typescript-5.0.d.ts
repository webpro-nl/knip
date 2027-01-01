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

declare module 'typescript/async' {
  export const API: any;
  export const IndexKind: any;
  export type NodeHandle = any;
  export type Project = any;
  export type Type = any;
}

declare module 'typescript/ast' {
  export type Node = any;
  export const getTokenAtPosition: any;
  export const SyntaxKind: any;
}

declare module 'typescript/ast/is' {
  export const isBinaryExpression: any;
  export const isCallExpression: any;
  export const isClassElement: any;
  export const isClassLikeDeclaration: any;
  export const isElementAccessExpression: any;
  export const isExpressionStatement: any;
  export const isForInStatement: any;
  export const isNoSubstitutionTemplateLiteral: any;
  export const isNumericLiteral: any;
  export const isPropertyAccessExpression: any;
  export const isSpreadAssignment: any;
  export const isStringLiteral: any;
}

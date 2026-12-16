declare module 'astro/jsx-runtime' {
  // @ts-expect-error Astro should fix this.
  export function Fragment(): any;
}

export {};

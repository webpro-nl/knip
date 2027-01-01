export default interface Emitter {
  on(event: string): void;
}

export default function Emitter(): Emitter {
  return { on() {} };
}

export const emitter = Emitter();

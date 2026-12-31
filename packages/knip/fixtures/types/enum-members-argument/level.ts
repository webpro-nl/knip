import { z } from 'zod';

export enum Level {
  Low = 'low',
  High = 'high',
}

export enum Size {
  Small = 'small',
  Large = 'large',
}

export namespace Unit {
  export const pixel = 'px';
  export const point = 'pt';
}

export const level = z.nativeEnum(Level);

export const unit = z.literal(Object.freeze(Unit).pixel);

export const parseSize = (Size: Record<string, string>) => z.nativeEnum(Size);

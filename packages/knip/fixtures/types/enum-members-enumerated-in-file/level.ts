export enum Level {
  Debug,
  Info,
  Warn,
}

export const getLevelName = (value: number) => Level[value];

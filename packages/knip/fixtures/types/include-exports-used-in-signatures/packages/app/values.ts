export interface ClientOptions {
  host: string;
}

export function createClient(options: ClientOptions) {
  return options.host;
}

export enum Mode {
  Fast,
  Slow,
}

export function formatMode(mode: Mode) {
  return mode;
}

export class Service {
  id = 1;
}

export function getService(): Service {
  return new Service();
}

export const DEFAULTS = { retries: 3 };

export function useDefaults(options: typeof DEFAULTS) {
  return options.retries;
}

export interface Detail {
  code: number;
}

export interface OuterReport {
  detail: Detail;
}

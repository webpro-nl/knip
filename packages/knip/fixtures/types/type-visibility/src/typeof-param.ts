// The only reference to an export in this file is a `typeof` in an exported signature
export function defaultFormatter(): void {}
export function unusedFormatter(): void {}
export function setFormatter(fn: typeof defaultFormatter): void {
  void fn;
}

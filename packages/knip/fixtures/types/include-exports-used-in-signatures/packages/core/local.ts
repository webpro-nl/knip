export interface LocalOption {
  flag: boolean;
}

export function runLocal(option: LocalOption) {
  return option.flag;
}

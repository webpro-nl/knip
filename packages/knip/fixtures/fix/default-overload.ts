export default function parse(input: string): string[];
export default function parse(input: string[]): string[];
export default function parse(input: string | string[]) {
  return Array.isArray(input) ? input : input.split(',');
}

export const parsed = parse('a,b');

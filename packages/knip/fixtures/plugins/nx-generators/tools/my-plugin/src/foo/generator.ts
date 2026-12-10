import { describe } from './helper.ts';

export default function generator() {
  return { name: describe() };
}

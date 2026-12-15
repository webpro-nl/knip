import { attempt } from './helper.ts';

export default function executor() {
  return { success: attempt() };
}

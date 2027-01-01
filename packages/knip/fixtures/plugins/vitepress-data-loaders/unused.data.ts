import { defineLoader } from 'vitepress';

export declare const data: string;

export default defineLoader({
  load: () => 'Never imported',
});

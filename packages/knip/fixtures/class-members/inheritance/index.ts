import { BaseRunner, FastRunner, type Runner } from './runner';

const runner: Runner = new FastRunner();
runner.start();

const base: BaseRunner = new FastRunner();
base.pause();

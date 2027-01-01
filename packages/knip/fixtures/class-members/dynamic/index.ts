import { Assigned, Keyed, Listed, Literal, Looped, Runner, Serialized, Spread } from './models';

export const read = <T extends Keyed>(item: T, key: keyof Keyed) => item[key];

export const body = JSON.stringify({ items: [new Serialized()] });

export const copy = { ...new Spread() };

export const entries = Object.entries(new Listed());

for (const key in new Looped()) console.log(key);

export const literal = new Literal()['used'];

const assigned = new Assigned();
assigned.written = 2;
assigned.setter = 2;
export const isEqual = assigned.compared === 2;
export const returned = (assigned.returned = 2);

const start = (runner: { run(): void }) => runner.run();
start(new Runner());

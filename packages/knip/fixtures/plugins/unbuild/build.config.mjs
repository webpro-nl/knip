import { defineBuildConfig } from 'unbuild';

const workers = ['src/worker.ts'];

export default defineBuildConfig(workers.map(input => ({ entries: [input], declaration: false })));

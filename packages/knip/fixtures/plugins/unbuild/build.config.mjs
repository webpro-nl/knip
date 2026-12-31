import { defineBuildConfig } from 'unbuild';

const workers = ['src/worker'];

export default defineBuildConfig(workers.map(input => ({ entries: [input], declaration: false })));

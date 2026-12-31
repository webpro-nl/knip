import { vi as vitest } from 'vitest';

vitest.mock('node:fs', () => vitest.importActual('memfs'));

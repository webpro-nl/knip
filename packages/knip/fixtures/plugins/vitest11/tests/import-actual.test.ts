vi.mock('ioredis', async () => {
  const { default: Redis } = await vi.importActual<{ default: new () => unknown }>('ioredis-mock');
  return { default: Redis };
});

vi.mock('../src/partial.js', async () => ({
  ...(await vi.importActual<object>('../src/partial.js')),
  read: () => 'mocked',
}));

vi.stubGlobal('fetch', () => {});

function shadow(vi: { importActual: (path: string) => void }) {
  vi.importActual('uuid');
}

const loader = { importActual: (path: string) => path };
loader.importActual('uuid');

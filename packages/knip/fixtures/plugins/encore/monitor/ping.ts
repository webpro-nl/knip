import { api } from 'encore.dev/api';

export const ping = api({ expose: true, method: 'GET', path: '/ping/:url' }, async ({ url }: { url: string }) => {
  const resp = await fetch(url);
  return { up: resp.status < 400 };
});

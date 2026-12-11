import { greet } from './_lib/greet.js';

export default function handler(request) {
  const name = new URL(request.url).searchParams.get('name') ?? 'world';
  return new Response(greet(name));
}

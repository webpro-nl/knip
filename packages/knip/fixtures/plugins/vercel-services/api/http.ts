import { routes } from './routes.ts';

export default (request: Request) => routes[new URL(request.url).pathname]?.() ?? new Response(null, { status: 404 });

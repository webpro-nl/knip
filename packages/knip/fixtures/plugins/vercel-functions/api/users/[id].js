export function GET(request) {
  return Response.json({ id: new URL(request.url).pathname.split('/').pop() });
}

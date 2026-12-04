Deno.serve(async req => {
  const { name } = await req.json().catch(() => ({ name: 'World' }));
  return new Response(JSON.stringify({ message: `Hello from nested MCP tools, ${name}!` }), {
    headers: { 'Content-Type': 'application/json' },
  });
});

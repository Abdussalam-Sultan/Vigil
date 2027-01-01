// Supabase Edge Function Scaffold: daily-discovery-trigger
// Scheduled or manually invoked to trigger daily opportunity discovery.

Deno.serve(async (_req: Request): Promise<Response> => {
  return new Response(
    JSON.stringify({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'daily-discovery-trigger edge function is scaffolded and not yet implemented.',
      },
    }),
    {
      status: 501,
      headers: { 'Content-Type': 'application/json' },
    },
  );
});

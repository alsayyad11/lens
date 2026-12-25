// HTTP entry of the Edge Function. Only a caller who knows CRON_SECRET can start a run.
import { collectAll } from './run'
import { readApi } from './outbound'

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void }

Deno.serve(async (req) => {
  if (req.method === 'GET' && req.headers.get('x-api-key')) return readApi(req, { url: Deno.env.get('SUPABASE_URL')!, serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')! })
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('Forbidden', { status: 401 })
  const out = await collectAll({ url: Deno.env.get('SUPABASE_URL')!, serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, youtubeKey: Deno.env.get('YOUTUBE_API_KEY') })
  return Response.json(out)
})

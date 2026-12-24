// Cria uma conta só para quem tem um convite válido. A conta já nasce confirmada: o Supabase grátis não manda e-mail
// para quem está fora da equipe do projeto. O convite é gasto depois, quando a pessoa entra no grupo (função `entrar`).

/** Chamada com a chave de serviço, que só existe aqui dentro (o Supabase entrega em SUPABASE_SERVICE_ROLE_KEY). */
async function admin(path: string, body: unknown): Promise<{ ok: boolean; data: unknown }> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}${path}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, data: await r.json().catch(() => null) };
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (body: unknown) => Response.json(body, { headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: cors });
  const { email, password, code } = await req.json().catch(() => ({}));
  if (typeof email !== 'string' || typeof password !== 'string' || typeof code !== 'string') return reply({ error: 'dados' });
  const invite = await admin('/rest/v1/rpc/convite_vale', { codigo: code });
  if (!invite.ok) { console.error(invite.data); return reply({ error: 'servidor' }); }
  if (invite.data !== true) return reply({ error: 'convite' });
  const made = await admin('/auth/v1/admin/users', { email, password, email_confirm: true });
  if (!made.ok) return reply({ error: (made.data as { error_code?: string } | null)?.error_code ?? 'servidor' });
  return reply({ ok: true });
});

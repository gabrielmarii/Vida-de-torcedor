// EXEMPLO (não publicado): servidor próprio para as respostas por IA do chat livre.
// Roda como Cloudflare Worker. A chave da Anthropic fica só aqui, como segredo
// do servidor (wrangler secret put ANTHROPIC_API_KEY), nunca no APK nem no site.
//
// Protocolo combinado com src/services/chatAI.ts:
//   POST { contexto: AIContext }  →  { texto: string }
// O jogo já decidiu o que acontece (aceitou convite, Pix, briga...); a IA só escreve a fala.

import Anthropic from '@anthropic-ai/sdk';

interface Env {
  ANTHROPIC_API_KEY: string;
  /** origem permitida (ex.: https://gabrielmarii.github.io); "*" libera tudo */
  ALLOWED_ORIGIN?: string;
  /** opcional: troque o modelo aqui (padrão claude-opus-5-5) */
  MODEL?: string;
}

const SYSTEM = `Você escreve UMA mensagem de chat de um personagem do jogo "Minha Vida, Meu Futebol".
Fale como a pessoa descrita em "persona" (papel, idade, time, traço de personalidade, humor e afinidade com o jogador), em português do Brasil informal de WhatsApp.
Regras: 1 a 2 frases curtas; pode usar gírias e emojis com moderação; nunca diga que é uma IA.
Respeite TODAS as decisões já tomadas em "fatos" e em "respostaOffline" (aceitou/recusou, valores, datas e horários). Não invente compromissos, valores ou acontecimentos novos.
Responda só com o texto da mensagem.`;

function cors(env: Env, origin: string | null) {
  const allowed = env.ALLOWED_ORIGIN ?? '*';
  return {
    'Access-Control-Allow-Origin': allowed === '*' ? '*' : origin === allowed ? allowed : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(env, req.headers.get('Origin'));
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    if (req.method !== 'POST') return new Response('Use POST', { status: 405, headers });
    let body: { contexto?: unknown };
    try { body = await req.json(); } catch { return new Response('JSON inválido', { status: 400, headers }); }
    const ctx = JSON.stringify(body.contexto ?? {}).slice(0, 12000);
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    try {
      const msg = await client.beta.messages.create({
        model: env.MODEL ?? 'claude-opus-5-5',
        max_tokens: 1024,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        messages: [{ role: 'user', content: `Contexto da conversa (JSON):\n${ctx}\n\nEscreva a próxima mensagem do personagem.` }],
      });
      if (msg.stop_reason === 'refusal') return Response.json({ texto: '' }, { headers });
      const texto = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(' ').trim().slice(0, 400);
      return Response.json({ texto }, { headers });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return new Response('Limite de uso', { status: 429, headers });
      if (e instanceof Anthropic.APIError) return new Response(`Erro da API (${e.status})`, { status: 502, headers });
      return new Response('Erro', { status: 500, headers });
    }
  },
};

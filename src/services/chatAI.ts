// Ponto de integração opcional com IA para o chat livre do Resenha.
//
// O jogo NUNCA guarda chave de API: o APK e o site são públicos. Quem quiser
// respostas por IA configura a URL de um servidor próprio (ex.: o exemplo em
// server/chat-ai/), que guarda a chave no servidor e chama o modelo.
//
// Protocolo: POST <url> com JSON { contexto: AIContext } e resposta { texto: string }.
// Sem URL, sem rede ou com erro/timeout, vale a resposta offline do motor.

import type { AIContext } from '../engine/conversa';

const KEY = 'minha-vida-meu-futebol:chat-ai';

export interface ChatAIConfig { url: string; enabled: boolean }

export function getChatAI(): ChatAIConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const c = JSON.parse(raw) as Partial<ChatAIConfig>;
      return { url: typeof c.url === 'string' ? c.url : '', enabled: !!c.enabled };
    }
  } catch { /* sem localStorage */ }
  return { url: '', enabled: false };
}

export function setChatAI(c: ChatAIConfig) {
  try { localStorage.setItem(KEY, JSON.stringify({ url: c.url.trim(), enabled: c.enabled })); } catch { /* ignora */ }
}

export const validUrl = (u: string) => /^https:\/\/[^\s]+$/i.test(u.trim()) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u.trim());

export function chatAIActive() {
  const c = getChatAI();
  return c.enabled && validUrl(c.url) && (typeof navigator === 'undefined' || navigator.onLine !== false);
}

/** Pede o texto à IA. Devolve null em qualquer falha (o jogo usa a resposta offline). */
export async function aiReply(ctx: AIContext, timeoutMs = 9000): Promise<string | null> {
  const c = getChatAI();
  if (!chatAIActive()) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(c.url.trim(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contexto: ctx }), signal: ctl.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { texto?: unknown; text?: unknown };
    const t = typeof data.texto === 'string' ? data.texto : typeof data.text === 'string' ? data.text : '';
    const clean = t.replace(/\s+/g, ' ').trim();
    return clean ? clean.slice(0, 400) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Testa a URL configurada com uma conversa de exemplo. */
export async function testChatAI(url: string): Promise<{ ok: boolean; msg: string }> {
  if (!validUrl(url)) return { ok: false, msg: 'Use um endereço https:// (ou http://localhost para testes).' };
  const prev = getChatAI();
  setChatAI({ url, enabled: true });
  const ctx: AIContext = {
    persona: { name: 'Teste', papel: 'amigo', genero: 'm', time: 'Corinthians', rivalDoJogador: false, humor: 'normal' },
    jogador: { nome: 'Você', time: 'Corinthians', cidade: 'Itapetininga' },
    conversa: [{ de: 'Você', texto: 'E aí, tudo certo?' }],
    fatos: [], respostaOffline: 'Tudo certo! E você?', regras: 'Responda curto em português.',
  };
  const t = await aiReply(ctx, 12000);
  setChatAI(prev);
  return t ? { ok: true, msg: `Funcionou: "${t}"` } : { ok: false, msg: 'Sem resposta válida do servidor.' };
}

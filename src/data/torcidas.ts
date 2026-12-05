// Torcidas organizadas REAIS dos clubes (nomes e ano de fundação quando
// conhecido). Mensalidade, adesão, agenda, sedes, cânticos e comportamento
// são SIMULADOS pelo jogo, sempre com foco em festa, bandeiras, bateria,
// mosaicos, caravanas e ações sociais. Clubes sem organizada cadastrada
// ganham uma torcida genérica marcada como simulada.

import { clubById } from './clubs';

export interface TorcidaDef {
  id: string;
  clubId: string;
  name: string;
  short: string;
  /** ano de fundação (só quando conhecido) */
  founded?: number;
  /** organizada tradicional (uniforme, bateria, quadra) ou barra (estilo hinchada, foco em cantar o jogo todo) */
  style: 'organizada' | 'barra';
  emoji: string;
  adesao: number;
  monthly: number;
  /** nome real (false = torcida genérica simulada) */
  real: boolean;
}

const T = (clubId: string, id: string, name: string, short: string, founded: number | undefined, style: TorcidaDef['style'], emoji: string, adesao: number, monthly: number): TorcidaDef =>
  ({ id, clubId, name, short, ...(founded ? { founded } : {}), style, emoji, adesao, monthly, real: true });

export const TORCIDAS: TorcidaDef[] = [
  // São Paulo (capital e litoral)
  T('corinthians', 'gavioes', 'Gaviões da Fiel', 'Gaviões', 1969, 'organizada', '🦅', 120, 45),
  T('corinthians', 'camisa-12', 'Camisa 12', 'Camisa 12', 1971, 'organizada', '🎽', 90, 35),
  T('corinthians', 'pavilhao-9', 'Pavilhão Nove', 'Pavilhão 9', undefined, 'organizada', '9️⃣', 80, 30),
  T('palmeiras', 'mancha', 'Mancha Alviverde (Mancha Verde)', 'Mancha', 1983, 'organizada', '🐷', 120, 45),
  T('palmeiras', 'tup', 'Torcida Uniformizada do Palmeiras', 'TUP', undefined, 'organizada', '🟢', 90, 35),
  T('sao-paulo', 'independente', 'Torcida Tricolor Independente', 'Independente', 1972, 'organizada', '🔴', 110, 42),
  T('sao-paulo', 'dragoes', 'Dragões da Real', 'Dragões', undefined, 'organizada', '🐉', 90, 35),
  T('santos', 'jovem-santos', 'Torcida Jovem do Santos', 'Jovem', 1969, 'organizada', '🐳', 100, 38),
  T('santos', 'sangue-jovem', 'Sangue Jovem', 'Sangue Jovem', undefined, 'organizada', '⚪', 70, 28),
  T('portuguesa', 'leoes', 'Leões da Fabulosa', 'Leões', undefined, 'organizada', '🦁', 60, 25),
  // Rio de Janeiro
  T('flamengo', 'raca', 'Raça Rubro-Negra', 'Raça', 1977, 'organizada', '🔥', 110, 42),
  T('flamengo', 'jovem-fla', 'Torcida Jovem do Flamengo', 'Jovem Fla', 1967, 'organizada', '🦅', 100, 40),
  T('fluminense', 'young-flu', 'Young Flu', 'Young Flu', 1970, 'organizada', '🇮🇹', 90, 35),
  T('fluminense', 'forca-flu', 'Força Flu', 'Força Flu', undefined, 'organizada', '💪', 70, 28),
  T('botafogo', 'furia', 'Fúria Jovem do Botafogo', 'Fúria', undefined, 'organizada', '⭐', 90, 35),
  T('botafogo', 'loucos', 'Loucos pelo Botafogo', 'Loucos', undefined, 'barra', '🥁', 60, 25),
  T('vasco', 'forca-jovem', 'Força Jovem do Vasco', 'Força Jovem', 1970, 'organizada', '✠', 100, 38),
  T('vasco', 'guerreiros', 'Guerreiros do Almirante', 'Guerreiros', undefined, 'barra', '⚓', 60, 25),
  // Minas Gerais
  T('cruzeiro', 'mafia-azul', 'Máfia Azul', 'Máfia Azul', 1977, 'organizada', '🦊', 100, 38),
  T('atletico-mg', 'galoucura', 'Galoucura', 'Galoucura', undefined, 'organizada', '🐓', 100, 38),
  T('atletico-mg', 'movimento-105', 'Movimento 105 Minutos', '105 Minutos', undefined, 'barra', '⏱️', 60, 25),
  // Sul
  T('gremio', 'geral', 'Geral do Grêmio', 'Geral', undefined, 'barra', '🥁', 70, 30),
  T('gremio', 'super-raca', 'Super Raça Gremista', 'Super Raça', undefined, 'organizada', '🇪🇪', 70, 28),
  T('internacional', 'guarda-popular', 'Guarda Popular', 'Guarda', undefined, 'barra', '🥁', 70, 30),
  T('internacional', 'camisa-12-inter', 'Camisa 12 do Inter', 'Camisa 12', undefined, 'organizada', '🎽', 70, 28),
  T('coritiba', 'imperio', 'Império Alviverde', 'Império', undefined, 'organizada', '👑', 80, 30),
  T('athletico-pr', 'fanaticos', 'Os Fanáticos', 'Fanáticos', undefined, 'organizada', '🌪️', 80, 30),
  // Nordeste e Norte
  T('bahia', 'bamor', 'Bamor', 'Bamor', undefined, 'organizada', '💙', 90, 35),
  T('vitoria', 'imbativeis', 'Os Imbatíveis', 'Imbatíveis', undefined, 'organizada', '🦁', 80, 30),
  T('sport', 'jovem-sport', 'Torcida Jovem do Sport', 'Jovem', undefined, 'organizada', '🦁', 80, 30),
  T('nautico', 'fanautico', 'Fanáutico', 'Fanáutico', undefined, 'organizada', '⚓', 70, 28),
  T('santa-cruz', 'inferno-coral', 'Inferno Coral', 'Inferno Coral', undefined, 'organizada', '🔥', 70, 28),
  T('fortaleza', 'tuf', 'Torcida Uniformizada do Fortaleza', 'TUF', undefined, 'organizada', '🦁', 80, 30),
  T('ceara', 'cearamor', 'Cearamor', 'Cearamor', undefined, 'organizada', '🖤', 80, 30),
  T('csa', 'mancha-azul-csa', 'Mancha Azul', 'Mancha Azul', undefined, 'organizada', '🔵', 60, 25),
  T('remo', 'remocada', 'Remoçada', 'Remoçada', undefined, 'organizada', '🦁', 70, 28),
  T('paysandu', 'terror', 'Terror Bicolor', 'Terror Bicolor', undefined, 'organizada', '🐺', 70, 28),
  // Centro-Oeste e interior
  T('goias', 'forca-jovem-goias', 'Força Jovem Goiás', 'Força Jovem', undefined, 'organizada', '💚', 70, 28),
  T('ponte-preta', 'jovem-ponte', 'Torcida Jovem da Ponte Preta', 'Jovem', undefined, 'organizada', '⚫', 60, 25),
];

const BY_CLUB = new Map<string, TorcidaDef[]>();
for (const t of TORCIDAS) BY_CLUB.set(t.clubId, [...(BY_CLUB.get(t.clubId) ?? []), t]);

/** Organizadas do clube. Sem cadastro real, devolve uma torcida genérica simulada. */
export function torcidasOf(clubId: string): TorcidaDef[] {
  const list = BY_CLUB.get(clubId);
  if (list) return list;
  const c = clubById(clubId);
  return [{ id: `uniformizada-${clubId}`, clubId, name: `Torcida Uniformizada do ${c.name}`, short: 'Uniformizada', style: 'organizada', emoji: '📣', adesao: 50, monthly: 20, real: false }];
}

export function torcidaById(id: string): TorcidaDef | undefined {
  return TORCIDAS.find((t) => t.id === id) ?? (id.startsWith('uniformizada-') ? torcidasOf(id.slice('uniformizada-'.length))[0] : undefined);
}

/** Nome real do programa de sócio de alguns clubes (os demais usam "Sócio-torcedor"). */
export const SOCIO_PROGRAM: Record<string, string> = {
  corinthians: 'Fiel Torcedor',
  palmeiras: 'Avanti',
  flamengo: 'Nação Rubro-Negra',
  santos: 'Sócio Rei',
  cruzeiro: 'Sócio 5 Estrelas',
  'atletico-mg': 'Galo na Veia',
  vasco: 'Sócio Gigante',
  bahia: 'Sócio Esquadrão',
};

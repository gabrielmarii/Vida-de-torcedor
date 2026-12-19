// Aeroportos e rodoviárias: estrutura, acesso e dicas. Nomes, terminais e
// linhas de transporte são reais; preços e tempos são APROXIMADOS/SIMULADOS.

import type { AccessMode } from '../engine/types';
import { CITIES, WORLD_HOMES, cityById } from './cities';

export interface AccessOption { mode: AccessMode; name: string; price: number; minutes: number; note?: string }

export interface TerminalInfo {
  key: string;
  kind: 'aeroporto' | 'rodoviaria';
  name: string;
  code?: string;
  cityId: string;
  kmFromCenter: number;
  /** 1 = pequeno, 2 = médio, 3 = grande (fila, lojas, distâncias internas) */
  size: 1 | 2 | 3;
  terminals?: string[];
  /** transporte público até o terminal (app e táxi são calculados) */
  publicAccess: AccessOption[];
  services: string[];
  tip: string;
  /** comida dentro do terminal custa x vezes a da rua */
  foodMult: number;
}

const bus = (name: string, price: number, minutes: number, note?: string): AccessOption => ({ mode: 'onibus', name, price, minutes, note });
const metro = (name: string, price: number, minutes: number, note?: string): AccessOption => ({ mode: 'metro', name, price, minutes, note });
const trem = (name: string, price: number, minutes: number, note?: string): AccessOption => ({ mode: 'trem', name, price, minutes, note });

const AIR: Omit<TerminalInfo, 'key' | 'kind'>[] = [
  { code: 'GRU', name: 'Aeroporto Internacional de Guarulhos', cityId: 'sao-paulo', kmFromCenter: 25, size: 3, terminals: ['Terminal 1', 'Terminal 2', 'Terminal 3 (internacional)'], publicAccess: [trem('CPTM Linha 13-Jade (Aeroporto-Guarulhos)', 5.2, 75, 'trem até o terminal 2 e ônibus grátis entre terminais'), bus('Airport Bus Service (executivo)', 49, 70, 'sai da Paulista, Tietê, Barra Funda e Congonhas'), bus('EMTU 257 até o metrô Tatuapé', 7.5, 85)], services: ['Salas VIP', 'Praça de alimentação', 'Farmácia', 'Casa de câmbio', 'Hotel no aeroporto', 'Guarda-volumes'], tip: 'O maior aeroporto do país: chegue 2h antes em voo doméstico e 3h no internacional. Veja o terminal no cartão de embarque.', foodMult: 2.2 },
  { code: 'CGH', name: 'Aeroporto de Congonhas', cityId: 'sao-paulo', kmFromCenter: 9, size: 2, publicAccess: [bus('Ônibus urbano (SPTrans)', 5, 50), metro('Metrô + ônibus (estação São Judas)', 5.2, 45)], services: ['Praça de alimentação', 'Farmácia', 'Livraria'], tip: 'Dentro da cidade e com pista curta: só voos domésticos. Trânsito da Washington Luís engana no fim da tarde.', foodMult: 2 },
  { code: 'VCP', name: 'Aeroporto Internacional de Viracopos', cityId: 'campinas', kmFromCenter: 14, size: 3, publicAccess: [bus('Ônibus executivo para São Paulo (Barra Funda/Tietê)', 46, 100), bus('Ônibus urbano até o centro de Campinas', 5.6, 50)], services: ['Praça de alimentação', 'Farmácia', 'Casa de câmbio', 'Sala VIP'], tip: 'Principal base da Azul: muitas conexões rápidas. Para quem é do interior paulista, costuma ser mais perto que Guarulhos.', foodMult: 1.9 },
  { code: 'GIG', name: 'Aeroporto Internacional do Galeão (Tom Jobim)', cityId: 'rio', kmFromCenter: 20, size: 3, terminals: ['Terminal 1', 'Terminal 2'], publicAccess: [bus('BRT TransCarioca', 4.7, 75, 'ligação com o metrô em Vicente de Carvalho'), bus('Ônibus Premium (Centro e Zona Sul)', 20, 70)], services: ['Salas VIP', 'Praça de alimentação', 'Casa de câmbio', 'Farmácia', 'Hotel no aeroporto'], tip: 'Pela Linha Vermelha o trânsito varia muito: deixe folga na ida para jogo no Maracanã.', foodMult: 2.1 },
  { code: 'SDU', name: 'Aeroporto Santos Dumont', cityId: 'rio', kmFromCenter: 2, size: 2, publicAccess: [metro('VLT Carioca (parada Santos Dumont)', 4.7, 25), bus('Ônibus urbano', 4.7, 30)], services: ['Praça de alimentação', 'Farmácia', 'Vista para o Pão de Açúcar'], tip: 'No Centro, colado na Baía de Guanabara: chega rápido em qualquer lugar.', foodMult: 1.9 },
  { code: 'CNF', name: 'Aeroporto Internacional de Confins (BH Airport)', cityId: 'belo-horizonte', kmFromCenter: 40, size: 3, publicAccess: [bus('Conexão Aeroporto (executivo até o Centro/rodoviária)', 34, 70), bus('Ônibus convencional 5250', 14, 95)], services: ['Praça de alimentação', 'Sala VIP', 'Farmácia', 'Hotel no aeroporto'], tip: 'Fica a ~40 km de BH, em Confins. Calcule bem a volta do Mineirão.', foodMult: 1.9 },
  { code: 'PLU', name: 'Aeroporto da Pampulha', cityId: 'belo-horizonte', kmFromCenter: 9, size: 1, publicAccess: [bus('Ônibus urbano', 6, 40)], services: ['Lanchonete'], tip: 'Pertinho do Mineirão: poucos voos regionais.', foodMult: 1.5 },
  { code: 'BSB', name: 'Aeroporto Internacional de Brasília', cityId: 'brasilia', kmFromCenter: 11, size: 3, publicAccess: [bus('Linha 113 (Executivo Aeroporto)', 14, 35, 'até a Rodoviária do Plano Piloto'), bus('Ônibus 102', 5.5, 45)], services: ['Salas VIP', 'Praça de alimentação', 'Farmácia', 'Casa de câmbio'], tip: 'Grande hub de conexões do país: boa parte dos voos para o Norte e o Nordeste passa por aqui.', foodMult: 2 },
  { code: 'SSA', name: 'Aeroporto Internacional de Salvador', cityId: 'salvador', kmFromCenter: 28, size: 2, publicAccess: [metro('Metrô Linha 2 (estação Aeroporto)', 4.4, 55, 'passarela/ônibus curto até a estação')], services: ['Praça de alimentação', 'Farmácia', 'Casa de câmbio'], tip: 'O metrô chega perto do aeroporto e passa na Arena Fonte Nova (Linha 1, conexão em Acesso Norte).', foodMult: 1.8 },
  { code: 'POA', name: 'Aeroporto Internacional Salgado Filho', cityId: 'porto-alegre', kmFromCenter: 7, size: 2, publicAccess: [trem('Aeromóvel + Trensurb (estação Aeroporto)', 5.3, 30)], services: ['Praça de alimentação', 'Sala VIP', 'Farmácia', 'Casa de câmbio'], tip: 'O Aeromóvel liga o aeroporto ao trem metropolitano em poucos minutos.', foodMult: 1.8 },
  { code: 'REC', name: 'Aeroporto Internacional do Recife (Guararapes)', cityId: 'recife', kmFromCenter: 11, size: 2, publicAccess: [metro('Metrô Linha Sul (estação Aeroporto)', 4.25, 35)], services: ['Praça de alimentação', 'Sala VIP', 'Farmácia', 'Casa de câmbio'], tip: 'Um dos poucos aeroportos com metrô na porta. Hub da Azul no Nordeste.', foodMult: 1.8 },
  { code: 'FOR', name: 'Aeroporto Internacional de Fortaleza', cityId: 'fortaleza', kmFromCenter: 6, size: 2, publicAccess: [bus('Ônibus urbano (linha Aeroporto)', 4.5, 40)], services: ['Praça de alimentação', 'Farmácia', 'Casa de câmbio'], tip: 'Perto do Castelão (uns 15 min de carro sem trânsito).', foodMult: 1.7 },
  { code: 'CWB', name: 'Aeroporto Internacional Afonso Pena', cityId: 'curitiba', kmFromCenter: 18, size: 2, publicAccess: [bus('Ligeirinho/Executivo Aeroporto', 18, 45), bus('Ônibus metropolitano', 6, 60)], services: ['Praça de alimentação', 'Farmácia', 'Sala VIP'], tip: 'Fica em São José dos Pinhais; inverno com neblina pode fechar o aeroporto pela manhã.', foodMult: 1.8 },
  { code: 'FLN', name: 'Floripa Airport (Hercílio Luz)', cityId: 'florianopolis', kmFromCenter: 12, size: 2, publicAccess: [bus('Ônibus urbano até o TICEN', 6.5, 50)], services: ['Praça de alimentação', 'Farmácia', 'Casa de câmbio'], tip: 'Terminal novo e organizado; muitos voos para a Argentina no verão.', foodMult: 1.8 },
  { code: 'BEL', name: 'Aeroporto Internacional de Belém', cityId: 'belem', kmFromCenter: 10, size: 2, publicAccess: [bus('Ônibus urbano', 4.6, 50)], services: ['Praça de alimentação', 'Farmácia'], tip: 'Chuva no fim da tarde é quase certa: conte com trânsito lento.', foodMult: 1.7 },
  { code: 'MAO', name: 'Aeroporto Internacional Eduardo Gomes', cityId: 'manaus', kmFromCenter: 14, size: 2, publicAccess: [bus('Ônibus 306', 4.5, 55)], services: ['Praça de alimentação', 'Farmácia'], tip: 'Manaus tem fuso de -1h em relação a Brasília.', foodMult: 1.7 },
  { code: 'GYN', name: 'Aeroporto de Goiânia (Santa Genoveva)', cityId: 'goiania', kmFromCenter: 7, size: 1, publicAccess: [bus('Ônibus urbano', 5.3, 40)], services: ['Lanchonetes', 'Farmácia'], tip: 'Aeroporto compacto: dá para chegar 1h antes em voo doméstico.', foodMult: 1.6 },
  { code: 'NAT', name: 'Aeroporto Internacional de Natal', cityId: 'natal', kmFromCenter: 35, size: 1, publicAccess: [bus('Ônibus executivo para Natal', 25, 60)], services: ['Lanchonetes'], tip: 'Fica em São Gonçalo do Amarante, longe da cidade: transfer compartilhado é comum.', foodMult: 1.6 },
  { code: 'CGB', name: 'Aeroporto Internacional Marechal Rondon', cityId: 'cuiaba', kmFromCenter: 10, size: 1, publicAccess: [bus('Ônibus metropolitano', 4.95, 45)], services: ['Lanchonetes'], tip: 'Fica em Várzea Grande, colado a Cuiabá. Calor forte o ano inteiro.', foodMult: 1.6 },
  { code: 'AEP', name: 'Aeroparque Jorge Newbery', cityId: 'buenos-aires', kmFromCenter: 7, size: 2, publicAccess: [bus('Colectivo (linhas 33 e 45)', 4, 40, 'pague com cartão SUBE')], services: ['Praça de alimentação', 'Casa de câmbio', 'Free shop'], tip: 'Na Costanera, perto de Palermo: bem mais prático que Ezeiza.', foodMult: 2 },
  { code: 'EZE', name: 'Aeropuerto Internacional Ezeiza', cityId: 'buenos-aires', kmFromCenter: 35, size: 3, publicAccess: [bus('Ônibus de transfer (Tienda León)', 60, 70), bus('Colectivo 8', 4, 120)], services: ['Free shop', 'Casa de câmbio', 'Salas VIP', 'Praça de alimentação'], tip: 'Longe do centro: o transfer em ônibus executivo é o mais usado por turistas.', foodMult: 2.3 },
  { code: 'MVD', name: 'Aeropuerto Internacional de Carrasco', cityId: 'montevideu', kmFromCenter: 20, size: 2, publicAccess: [bus('Ônibus interdepartamental até Tres Cruces', 9, 50)], services: ['Free shop', 'Casa de câmbio', 'Café'], tip: 'Terminal pequeno e tranquilo; o ônibus leva até a rodoviária Tres Cruces.', foodMult: 2.1 },
  { code: 'SCL', name: 'Aeropuerto Internacional Arturo Merino Benítez', cityId: 'santiago', kmFromCenter: 17, size: 3, publicAccess: [bus('Centropuerto / Turbus Aeropuerto', 12, 40)], services: ['Free shop', 'Casa de câmbio', 'Salas VIP'], tip: 'Controle agrícola (SAG) rígido: não leve frutas, queijo ou carne na mala.', foodMult: 2.2 },
  { code: 'BOG', name: 'Aeropuerto Internacional El Dorado', cityId: 'bogota', kmFromCenter: 15, size: 3, publicAccess: [bus('TransMilenio (alimentador do aeroporto)', 4, 60)], services: ['Free shop', 'Casa de câmbio', 'Salas VIP'], tip: 'Bogotá está a 2.600 m: vá com calma no primeiro dia.', foodMult: 2 },
  { code: 'LIM', name: 'Aeropuerto Internacional Jorge Chávez', cityId: 'lima', kmFromCenter: 17, size: 3, publicAccess: [bus('Ônibus Airport Express (Miraflores)', 30, 70)], services: ['Free shop', 'Casa de câmbio', 'Salas VIP'], tip: 'Fica em Callao; o trânsito até Miraflores pode passar de 1h no horário de pico.', foodMult: 2.1 },
  { code: 'LPB', name: 'Aeropuerto Internacional El Alto', cityId: 'la-paz', kmFromCenter: 14, size: 1, publicAccess: [bus('Minibus para o centro', 2, 50)], services: ['Café', 'Casa de câmbio'], tip: 'Um dos aeroportos mais altos do mundo (4.061 m). Ande devagar e beba água.', foodMult: 1.7 },
  { code: 'VVI', name: 'Aeropuerto Internacional Viru Viru', cityId: 'santa-cruz-bol', kmFromCenter: 16, size: 2, publicAccess: [bus('Micro para o centro', 3, 50)], services: ['Café', 'Casa de câmbio', 'Free shop'], tip: 'Santa Cruz fica na planície: calor úmido, nada de altitude.', foodMult: 1.6 },
];

const ROD: Omit<TerminalInfo, 'key' | 'kind'>[] = [
  { cityId: 'sao-paulo', name: 'Terminal Rodoviário Tietê', kmFromCenter: 5, size: 3, publicAccess: [metro('Metrô Linha 1-Azul (estação Portuguesa-Tietê)', 5.2, 25)], services: ['Praça de alimentação', 'Guarda-volumes', 'Farmácia', 'Caixas eletrônicos'], tip: 'Uma das maiores rodoviárias do mundo: os guichês ficam no piso superior e as plataformas no térreo.', foodMult: 1.5 },
  { cityId: 'rio', name: 'Rodoviária Novo Rio', kmFromCenter: 3, size: 3, publicAccess: [metro('VLT Carioca (parada Rodoviária)', 4.7, 20)], services: ['Praça de alimentação', 'Guarda-volumes', 'Farmácia'], tip: 'Na Zona Portuária: o VLT para na porta e leva ao Centro e ao Santos Dumont.', foodMult: 1.5 },
  { cityId: 'belo-horizonte', name: 'Rodoviária de Belo Horizonte', kmFromCenter: 1, size: 2, publicAccess: [metro('Metrô BH (estação Lagoinha)', 4.5, 15), bus('Ônibus urbano', 6, 20)], services: ['Lanchonetes', 'Guarda-volumes'], tip: 'Bem no Centro, ao lado da Praça Rio Branco. O executivo de Confins sai daqui.', foodMult: 1.3 },
  { cityId: 'brasilia', name: 'Rodoviária Interestadual de Brasília', kmFromCenter: 6, size: 2, publicAccess: [metro('Metrô DF (estação Shopping)', 5.5, 20)], services: ['Lanchonetes', 'Guarda-volumes', 'Farmácia'], tip: 'Não confunda com a Rodoviária do Plano Piloto (essa é a de ônibus urbanos).', foodMult: 1.3 },
  { cityId: 'curitiba', name: 'Rodoferroviária de Curitiba', kmFromCenter: 2, size: 2, publicAccess: [bus('Ônibus/Ligeirinho', 6, 15)], services: ['Lanchonetes', 'Guarda-volumes', 'Trem para Morretes'], tip: 'Ônibus e trem turístico no mesmo prédio.', foodMult: 1.3 },
  { cityId: 'porto-alegre', name: 'Rodoviária de Porto Alegre', kmFromCenter: 2, size: 2, publicAccess: [trem('Trensurb (estação Rodoviária)', 5.3, 10)], services: ['Lanchonetes', 'Guarda-volumes', 'Farmácia'], tip: 'Linhas para Uruguai e Argentina saem daqui: leve o documento.', foodMult: 1.3 },
  { cityId: 'salvador', name: 'Rodoviária de Salvador', kmFromCenter: 7, size: 2, publicAccess: [metro('Metrô Linha 1 (estação Rodoviária)', 4.4, 15)], services: ['Lanchonetes', 'Guarda-volumes', 'Shopping ao lado'], tip: 'De frente para o Shopping da Bahia; o metrô chega na Fonte Nova (Campo da Pólvora).', foodMult: 1.3 },
  { cityId: 'recife', name: 'Terminal Integrado de Passageiros (TIP)', kmFromCenter: 14, size: 2, publicAccess: [metro('Metrô Linha Centro (estação Rodoviária)', 4.25, 30)], services: ['Lanchonetes', 'Guarda-volumes'], tip: 'Fica longe do centro, em Jaboatão: o metrô resolve.', foodMult: 1.3 },
  { cityId: 'florianopolis', name: 'Rodoviária Rita Maria', kmFromCenter: 1, size: 2, publicAccess: [bus('Ônibus urbano', 6.5, 10)], services: ['Lanchonetes', 'Guarda-volumes'], tip: 'Na cabeceira da ponte, perto do centro da Ilha.', foodMult: 1.3 },
  { cityId: 'itapetininga', name: 'Terminal Rodoviário de Itapetininga', kmFromCenter: 1.5, size: 1, publicAccess: [bus('Circular urbano', 5, 15)], services: ['Lanchonete', 'Guichês'], tip: 'Saídas frequentes para Sorocaba e São Paulo (Barra Funda). Chegue 20 min antes.', foodMult: 1.1 },
  { cityId: 'sorocaba', name: 'Rodoviária de Sorocaba', kmFromCenter: 3, size: 2, publicAccess: [bus('Ônibus urbano (BRT)', 5, 20)], services: ['Lanchonetes', 'Guichês'], tip: 'Muitos horários para São Paulo e para o interior.', foodMult: 1.2 },
  { cityId: 'campinas', name: 'Rodoviária de Campinas', kmFromCenter: 2, size: 2, publicAccess: [bus('Ônibus urbano', 5.6, 15)], services: ['Lanchonetes', 'Guarda-volumes'], tip: 'Ônibus para São Paulo a cada poucos minutos.', foodMult: 1.2 },
  { cityId: 'buenos-aires', name: 'Terminal de Ómnibus de Retiro', kmFromCenter: 3, size: 3, publicAccess: [metro('Subte Linha C (Retiro)', 4, 15)], services: ['Lanchonetes', 'Casa de câmbio', 'Guarda-volumes'], tip: 'Ao lado da estação de trem de Retiro. Movimentado: cuidado com a mochila.', foodMult: 1.3 },
  { cityId: 'montevideu', name: 'Terminal Tres Cruces', kmFromCenter: 3, size: 2, publicAccess: [bus('Ônibus urbano', 9, 15)], services: ['Shopping', 'Casa de câmbio', 'Guarda-volumes'], tip: 'Rodoviária dentro de um shopping: dá para almoçar com calma.', foodMult: 1.3 },
];

const AIR_MAP = new Map(AIR.map((a) => [a.code!, { ...a, key: a.code!, kind: 'aeroporto' as const }]));
const ROD_MAP = new Map(ROD.map((r) => [r.cityId, { ...r, key: `rod:${r.cityId}`, kind: 'rodoviaria' as const }]));

/** Aeroporto em que a cidade/código aparece (fallback gerado para os que não têm ficha). */
export function airportInfo(code: string): TerminalInfo {
  const found = AIR_MAP.get(code);
  if (found) return found;
  const all = [...CITIES, ...WORLD_HOMES];
  const city = all.find((c) => c.airports.some((a) => a.code === code && a.transferMin <= 50)) ?? all.find((c) => c.airports.some((a) => a.code === code))!;
  const ap = city.airports.find((a) => a.code === code)!;
  return {
    key: code, kind: 'aeroporto', code, name: `Aeroporto ${ap.name.replace(/\s*\(.*\)$/, '')}`, cityId: city.id, kmFromCenter: Math.max(4, Math.round(ap.transferMin * 0.45)), size: 1,
    publicAccess: [bus('Ônibus urbano', city.country === 'Brasil' ? 5 : 3, ap.transferMin + 20)],
    services: ['Lanchonete', 'Guichês das companhias'], tip: 'Aeroporto pequeno: fila curta, mas poucos voos (perder um pode custar o dia).', foodMult: 1.5,
  };
}

export function busStationInfo(cityId: string): TerminalInfo {
  const found = ROD_MAP.get(cityId);
  if (found) return found;
  const c = cityById(cityId);
  const big = c.metro;
  return {
    key: `rod:${cityId}`, kind: 'rodoviaria', name: c.busStation, cityId, kmFromCenter: big ? 5 : 2, size: big ? 2 : 1,
    publicAccess: [bus('Ônibus urbano', c.country === 'Brasil' ? 5 : 3, big ? 30 : 15)],
    services: big ? ['Lanchonetes', 'Guarda-volumes', 'Guichês'] : ['Lanchonete', 'Guichês'], tip: big ? 'Chegue 30 min antes: plataformas podem mudar.' : 'Rodoviária pequena: 20 min de antecedência bastam.', foodMult: big ? 1.3 : 1.1,
  };
}

/** Terminal de um lado da viagem (texto do TransportOption). */
export function terminalOf(mode: string, terminalText: string, cityId: string): TerminalInfo | null {
  if (mode === 'aviao') return airportInfo(terminalText.slice(0, 3));
  if (mode === 'onibus') return busStationInfo(cityId);
  return null;
}

export const ACCESS_EMOJI: Record<AccessMode, string> = { app: '📱', taxi: '🚕', onibus: '🚌', metro: '🚇', trem: '🚆', carona: '🚗' };
export const ACCESS_LABEL: Record<AccessMode, string> = { app: 'Carro por app', taxi: 'Táxi', onibus: 'Ônibus', metro: 'Metrô/VLT', trem: 'Trem', carona: 'Carona' };

export const allAirportCodes = () => [...new Set(CITIES.flatMap((c) => c.airports.map((a) => a.code)))];

/** Opções de chegada ao terminal (ou de saída dele): app e táxi sempre; público quando existe. */
export function accessOptions(t: TerminalInfo, baseMin: number): AccessOption[] {
  const km = t.kmFromCenter;
  const app: AccessOption = { mode: 'app', name: 'Carro por aplicativo', price: Math.round(14 + km * 3.4 + (t.size === 3 ? 12 : 0)), minutes: baseMin, note: 'porta a porta; no pico o preço sobe e o trânsito pesa' };
  const taxi: AccessOption = { mode: 'taxi', name: 'Táxi', price: Math.round(20 + km * 4.8), minutes: Math.max(10, baseMin - 3), note: 'ponto no desembarque, sem surpresa de preço' };
  return [app, taxi, ...t.publicAccess];
}

export const ACCESS_RISK: Record<AccessMode, number> = { app: 0.07, taxi: 0.06, onibus: 0.06, metro: 0.015, trem: 0.015, carona: 0.1 };

/** Quanto custa o acesso escolhido (público: por pessoa; app/táxi: por corrida). */
export function accessCost(opt: AccessOption, passengers: number) {
  return Math.round(opt.price * (opt.mode === 'app' || opt.mode === 'taxi' ? 1 : passengers) * 100) / 100;
}

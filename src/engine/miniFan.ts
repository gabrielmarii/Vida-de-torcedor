// Torcedor mirim: filhos reagem aos jogos (estádio ou TV), vestem a camisa personalizada e juntam momentos.
import { clubById } from '../data/clubs';
import { shortName } from './people';
import { recordMemory, clubHue } from './memories';
import { cityById } from '../data/cities';
import { ageAt } from './time';
import { clamp, notify } from './util';
import type { KidInfo } from './life';
import type { GameState, MatchLogEntry, Person } from './types';

const MAX_MOMENTS = 8;

export function addKidMoment(info: KidInfo, t: number, text: string) {
  info.moments = [{ t, text }, ...(info.moments ?? [])].slice(0, MAX_MOMENTS);
}

const mood = (age: number, result: 'V' | 'E' | 'D', along: boolean, wearing: boolean, name: string) => {
  if (age < 3) return result === 'V' ? `${name} bateu palminha no gol.` : `${name} dormiu no segundo tempo.`;
  if (result === 'V') return `${name} ${along ? 'pulou na arquibancada' : 'saiu pulando pela sala'}${wearing ? ' com a camisa com o nome nas costas' : ''}. 🎉`;
  if (result === 'E') return `${name} ficou quieto(a), meio sem entender o empate.`;
  return `${name} chorou${wearing ? ' agarrado(a) na camisa' : ''} depois da derrota. Colo e sorvete. 🥲`;
};

/** Reação da criança a um jogo do seu time (uma vez por jogo). `along`: estava no estádio com você. */
export function kidMatchReaction(s: GameState, kid: Person, info: KidInfo, e: MatchLogEntry, along: boolean) {
  if (!e.result || (info.reactedAt ?? 0) >= e.t) return;
  const age = ageAt(kid.birth, s.now);
  if (age >= 18 || (!along && age < 2)) return;
  info.reactedAt = e.t;
  const wearing = !!info.shirt && info.shirt.teamId === s.character.clubId;
  const fx = s.league.fixtures.find((f) => f.id === e.fixtureId);
  const my = s.character.clubId;
  const opp = fx ? clubById(fx.home === my ? fx.away : fx.home).short : 'o adversário';
  const name = shortName(kid);
  const text = `${mood(age, e.result, along, wearing, name)} (x ${opp})`;
  addKidMoment(info, e.t, text);
  const boost = (wearing ? 1.5 : 1) * (along ? 1.5 : 1);
  if (e.result === 'V') {
    if (!info.decided) info.loyalty = clamp(info.loyalty + 3 * boost);
    kid.affinity = clamp(kid.affinity + 2);
    s.needs.happiness = clamp(s.needs.happiness + 2);
  } else if (e.result === 'D') {
    if (!info.decided && age >= 3) info.loyalty = clamp(info.loyalty - 2);
    kid.affinity = clamp(kid.affinity + 1);
    s.needs.stress = clamp(s.needs.stress + 1);
  }
  if (along && info.games === 1 && e.result === 'V' && wearing) {
    recordMemory(s, {
      key: `primeiro-jogo-vitoria:${kid.id}`, category: 'vida', art: '🧒', title: `${name} estreou na arquibancada com a camisa dele(a)`,
      desc: text, place: cityById(s.location.cityId).name, hue: clubHue(s),
      details: [{ label: 'Camisa', value: `${info.shirt!.name} ${info.shirt!.number}` }, { label: 'Resultado', value: 'Vitória' }],
    });
    notify(s, 'Estreia perfeita! 🧒🏟️', text, 'social');
  }
}

/** Entrega camisa personalizada a um filho: puxa para o seu time e vira momento. */
export function giveKidShirt(s: GameState, kid: Person, info: KidInfo, shirt: { name: string; number: number; teamId: string }) {
  info.shirt = { ...shirt, at: s.now };
  kid.affinity = clamp(kid.affinity + 7);
  if (!info.decided && shirt.teamId === s.character.clubId) info.loyalty = clamp(info.loyalty + 10);
  addKidMoment(info, s.now, `Ganhou a camisa ${shirt.name} ${shirt.number}. Não quis tirar mais.`);
}

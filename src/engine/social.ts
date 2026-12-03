import { CLUBS } from '../data/clubs';
import { FIRST_F, FIRST_M, LAST, PERSON_EMOJI_F, PERSON_EMOJI_M, TRAITS } from '../data/names';
import { DAY, mk, dateParts } from './time';
import type { GameState, Person, PersonRole } from './types';
import { R, clamp, notify, uid } from './util';

export function makePerson(s: GameState, role: PersonRole, opts: Partial<Person> = {}): Person {
  const r = R(s);
  const gender: 'm' | 'f' = opts.gender ?? (r.chance(0.5) ? 'm' : 'f');
  const first = gender === 'm' ? r.pick(FIRST_M) : r.pick(FIRST_F);
  const { y } = dateParts(s.now);
  const age = opts.birth ? 0 : role === 'pai' || role === 'mae' ? r.int(48, 66) : role === 'filho' ? 0 : r.int(19, 45);
  const birth = opts.birth ?? mk(y - age, r.int(1, 12), r.int(1, 28));
  const myClub = s.character.clubId;
  const clubId = opts.clubId ?? (role === 'rival' ? r.pick(CLUBS.filter((c) => c.id !== myClub)).id : r.chance(0.6) ? myClub : r.pick(CLUBS).id);
  return {
    id: uid(s, 'p'),
    name: `${first} ${opts.name ?? r.pick(LAST)}`,
    gender,
    birth,
    clubId,
    role,
    affinity: role === 'pai' || role === 'mae' || role === 'irmao' ? r.int(55, 80) : r.int(20, 45),
    romance: 0,
    emoji: gender === 'm' ? r.pick(PERSON_EMOJI_M) : r.pick(PERSON_EMOJI_F),
    trait: r.pick(TRAITS),
    lastContact: s.now,
    inTorcida: role !== 'pai' && role !== 'mae' && r.chance(0.2),
    ...opts,
    ...(opts.name ? { name: `${first} ${opts.name}` } : {}),
  };
}

export function initFamily(s: GameState) {
  const last = s.character.lastName.split(' ').pop() || 'Silva';
  s.people.push(makePerson(s, 'mae', { gender: 'f', name: last, clubId: s.character.clubId }));
  s.people.push(makePerson(s, 'pai', { gender: 'm', name: last }));
  if (R(s).chance(0.7)) s.people.push(makePerson(s, 'irmao', { name: last }));
  // dois conhecidos iniciais
  s.people.push(makePerson(s, 'amigo', { clubId: s.character.clubId, affinity: 55 }));
  s.people.push(makePerson(s, 'conhecido'));
}

export const MEET_PLACES = [
  { id: 'bar', name: 'Bar de esportes', cost: 60, minutes: 180, sameClub: 0.6, romance: 0.25 },
  { id: 'app', name: 'Aplicativo de encontros', cost: 0, minutes: 60, sameClub: 0.4, romance: 0.9 },
  { id: 'torcida', name: 'Encontro de torcedores', cost: 20, minutes: 180, sameClub: 1, romance: 0.15 },
  { id: 'academia', name: 'Academia', cost: 15, minutes: 90, sameClub: 0.5, romance: 0.3 },
  { id: 'churrasco', name: 'Churrasco', cost: 0, minutes: 0, sameClub: 0.6, romance: 0.2 },
  { id: 'rival', name: 'Rua', cost: 0, minutes: 0, sameClub: 0, romance: 0 },
  { id: 'estadio', name: 'Estádio', cost: 0, minutes: 0, sameClub: 1, romance: 0.15 },
];

export function meetPerson(s: GameState, placeId: string): Person | null {
  const r = R(s);
  const place = MEET_PLACES.find((p) => p.id === placeId)!;
  const extro = s.character.personality === 'festeiro' ? 0.2 : s.character.personality === 'racional' ? -0.1 : 0;
  if (!r.chance(0.65 + extro)) return null;
  const sameClub = r.chance(place.sameClub);
  const role: PersonRole = placeId === 'rival' ? 'rival' : 'conhecido';
  const p = makePerson(s, role, sameClub ? { clubId: s.character.clubId } : role === 'rival' ? {} : {});
  if (r.chance(place.romance) && s.relationship.status === 'solteiro') p.romance = r.int(10, 30);
  if (placeId === 'torcida') p.inTorcida = true;
  s.people.push(p);
  return p;
}

export const ROLE_NAMES: Record<PersonRole, string> = {
  pai: 'Pai', mae: 'Mãe', irmao: 'Irmão(ã)', amigo: 'Amigo(a)', conhecido: 'Conhecido(a)', rival: 'Rival', colega: 'Colega', parceiro: 'Parceiro(a)', filho: 'Filho(a)',
};

/** Promove conhecidos a amigos conforme afinidade. */
export function updateRoles(s: GameState) {
  for (const p of s.people) {
    if ((p.role === 'conhecido' || p.role === 'rival' || p.role === 'colega') && p.affinity >= 60) {
      p.role = 'amigo';
      notify(s, 'Nova amizade 🤝', `${p.name} agora é seu amigo(a).`, 'social');
    }
  }
}

export function socialDaily(s: GameState) {
  for (const p of s.people) {
    if (p.role === 'filho') continue;
    const days = (s.now - p.lastContact) / DAY;
    if (days > 14) p.affinity = clamp(p.affinity - 0.4);
    if (p.role === 'parceiro' && days > 5) p.romance = clamp(p.romance - 0.8);
  }
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  if (partner && partner.romance < 15 && s.relationship.status !== 'solteiro') {
    notify(s, 'Fim de relacionamento 💔', `${partner.name} terminou com você. Faltou atenção...`, 'social');
    partner.role = 'conhecido';
    s.relationship = { status: 'solteiro', partnerId: null, since: s.now };
    s.needs.happiness = clamp(s.needs.happiness - 25);
  }
  const due = s.counters['bebe'];
  if (due && s.now >= due) {
    delete s.counters['bebe'];
    const kid = makePerson(s, 'filho', { birth: s.now, clubId: s.character.clubId, affinity: 90, name: s.character.lastName.split(' ').pop() });
    s.people.push(kid);
    s.needs.happiness = clamp(s.needs.happiness + 30);
    notify(s, 'Nasceu! 👶', `${kid.name} chegou! Já tem até body do ${CLUBS.find((c) => c.id === s.character.clubId)!.name}. As despesas mensais aumentaram.`, 'social');
  }
  updateRoles(s);
}

export function birthdaysOn(s: GameState, t: number) {
  const { m, d } = dateParts(t);
  const out: { name: string; self: boolean }[] = [];
  const b = dateParts(s.character.birth);
  if (b.m === m && b.d === d) out.push({ name: `${s.character.firstName} (você)`, self: true });
  for (const p of s.people) {
    const pb = dateParts(p.birth);
    if (pb.m === m && pb.d === d && p.role !== 'conhecido') out.push({ name: p.name, self: false });
  }
  return out;
}

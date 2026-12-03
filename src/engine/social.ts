import { CLUBS } from '../data/clubs';
import { FIRST_F, FIRST_M, LAST, PERSON_EMOJI_F, PERSON_EMOJI_M, TRAITS } from '../data/names';
import { DAY, mk, dateParts } from './time';
import type { GameState, Person, PersonRole } from './types';
import { R, clamp, notify, uid } from './util';
import { EDITABLE_ROLES, genderForRole, isFamilyRole } from './people';
import { cityById } from '../data/cities';

export function makePerson(s: GameState, role: PersonRole, opts: Partial<Person> = {}): Person {
  const r = R(s);
  const gender: 'm' | 'f' = opts.gender ?? (r.chance(0.5) ? 'm' : 'f');
  const first = gender === 'm' ? r.pick(FIRST_M) : r.pick(FIRST_F);
  const { y } = dateParts(s.now);
  const age = opts.birth ? 0 : role === 'pai' || role === 'mae' ? r.int(48, 66) : role === 'avo' ? r.int(68, 88) : role === 'tio' ? r.int(40, 65) : role === 'filho' ? 0 : r.int(19, 45);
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
    affinity: role === 'pai' || role === 'mae' || role === 'irmao' || role === 'avo' ? r.int(55, 80) : role === 'tio' || role === 'primo' ? r.int(40, 65) : r.int(20, 45),
    romance: 0,
    emoji: gender === 'm' ? r.pick(PERSON_EMOJI_M) : r.pick(PERSON_EMOJI_F),
    trait: r.pick(TRAITS),
    lastContact: s.now,
    inTorcida: role !== 'pai' && role !== 'mae' && role !== 'avo' && r.chance(0.2),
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
  pai: 'Pai', mae: 'Mãe', irmao: 'Irmão(ã)', avo: 'Avô(ó)', tio: 'Tio(a)', primo: 'Primo(a)', amigo: 'Amigo(a)', conhecido: 'Conhecido(a)', rival: 'Rival', colega: 'Colega', parceiro: 'Parceiro(a)', filho: 'Filho(a)',
};

/** Promove conhecidos a amigos conforme afinidade. */
export function updateRoles(s: GameState) {
  for (const p of s.people) {
    // rival escolhido pelo jogador continua rival, por mais que a amizade cresça
    if (p.custom && p.role === 'rival') continue;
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

// ---------- Editar amigos e parentes ----------

export interface PersonForm {
  name: string;
  nickname: string;
  gender: 'm' | 'f';
  role: PersonRole;
  clubId: string;
  cityId: string;
  birth: number;
  emoji: string;
  trait: string;
  inTorcida: boolean;
  note: string;
}

interface Res { ok: boolean; msg: string }

/** Dados atuais da pessoa no formato do formulário de edição. */
export function personForm(s: GameState, p: Person): PersonForm {
  return {
    name: p.name, nickname: p.nickname ?? '', gender: p.gender, role: p.role, clubId: p.clubId,
    cityId: p.cityId ?? s.character.homeCityId, birth: p.birth, emoji: p.emoji, trait: p.trait,
    inTorcida: p.inTorcida, note: p.note ?? '',
  };
}

/** Formulário em branco para adicionar alguém novo. */
export function blankForm(s: GameState, role: PersonRole = 'amigo'): PersonForm {
  const { y } = dateParts(s.now);
  const age = role === 'pai' || role === 'mae' ? 55 : role === 'avo' ? 75 : role === 'tio' ? 50 : 28;
  return {
    name: '', nickname: '', gender: genderForRole(role, 'm'), role, clubId: s.character.clubId, cityId: s.character.homeCityId,
    birth: mk(y - age, 6, 15), emoji: role === 'mae' ? '👩' : role === 'avo' ? '👴' : '🧑', trait: TRAITS[0], inTorcida: false, note: '',
  };
}

function validate(s: GameState, f: PersonForm, current?: Person): string | null {
  const name = f.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2) return 'Escreva o nome da pessoa.';
  if (name.length > 40) return 'Nome muito comprido (máx. 40 letras).';
  if (f.nickname.trim().length > 20) return 'Apelido muito comprido (máx. 20 letras).';
  if (!CLUBS.some((c) => c.id === f.clubId)) return 'Escolha um time.';
  if (!cityById(f.cityId)) return 'Escolha uma cidade.';
  if (f.birth > s.now) return 'A data de nascimento está no futuro.';
  const locked = current && (current.role === 'parceiro' || current.role === 'filho');
  if (!locked && !EDITABLE_ROLES.includes(f.role)) return 'Relação inválida.';
  if (locked && f.role !== current!.role) return 'Essa relação muda pelo próprio jogo (namoro, casamento, filhos).';
  if (f.role === 'mae' || f.role === 'pai') {
    const other = s.people.find((x) => x.role === f.role && x.id !== current?.id);
    if (other) return `Você já tem ${f.role === 'mae' ? 'mãe' : 'pai'} na lista (${other.name}). Mude a relação dele(a) primeiro.`;
  }
  return null;
}

function applyForm(s: GameState, p: Person, f: PersonForm) {
  p.name = f.name.trim().replace(/\s+/g, ' ');
  p.nickname = f.nickname.trim() || undefined;
  p.gender = genderForRole(f.role, f.gender);
  p.role = f.role;
  p.clubId = f.clubId;
  p.cityId = f.cityId === s.character.homeCityId ? undefined : f.cityId;
  p.birth = f.birth;
  p.emoji = f.emoji || p.emoji;
  p.trait = f.trait.trim() || p.trait;
  p.inTorcida = f.inTorcida;
  p.note = f.note.trim() || undefined;
  p.custom = true;
  // a conversa no celular acompanha o nome/foto novos
  const chat = s.phone?.chats.find((c) => c.personId === p.id);
  if (chat) { chat.title = p.nickname ? `${p.nickname} (${p.name})` : p.name; chat.emoji = p.emoji; }
}

/** Salva as mudanças feitas pelo jogador em um amigo ou parente. */
export function editPerson(s: GameState, id: string, f: PersonForm): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return { ok: false, msg: 'Pessoa não encontrada.' };
  const err = validate(s, f, p);
  if (err) return { ok: false, msg: err };
  const wasFamily = isFamilyRole(p.role);
  applyForm(s, p, f);
  // virar parente aproxima um pouco; parente "rebaixado" não perde afinidade
  if (!wasFamily && isFamilyRole(p.role)) p.affinity = clamp(Math.max(p.affinity, 45));
  return { ok: true, msg: `${p.name} atualizado(a). ✏️` };
}

/** Adiciona alguém que o jogador conhece (amigo, parente, colega...). */
export function addPerson(s: GameState, f: PersonForm): Res & { id?: string } {
  const err = validate(s, f);
  if (err) return { ok: false, msg: err };
  const fam = isFamilyRole(f.role);
  const p: Person = {
    id: uid(s, 'p'), name: '', gender: 'm', birth: 0, clubId: '', role: 'amigo',
    affinity: fam ? (f.role === 'primo' || f.role === 'tio' ? 50 : 65) : f.role === 'amigo' ? 55 : f.role === 'rival' ? 20 : 30,
    romance: 0, emoji: '', trait: '', lastContact: s.now, inTorcida: false,
  };
  applyForm(s, p, f);
  s.people.push(p);
  return { ok: true, msg: `${p.name} entrou para a sua lista de ${fam ? 'parentes' : 'contatos'}. 🤝`, id: p.id };
}

/** Tira alguém da sua vida (e de grupos, convites, conversas e acompanhantes). */
export function removePerson(s: GameState, id: string): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return { ok: false, msg: 'Pessoa não encontrada.' };
  if (p.role === 'filho') return { ok: false, msg: 'Filho(a) não sai da sua vida. ❤️' };
  if (s.relationship.partnerId === id) {
    s.relationship = { status: 'solteiro', partnerId: null, since: s.now };
    s.needs.happiness = clamp(s.needs.happiness - 15);
  }
  s.people = s.people.filter((x) => x.id !== id);
  for (const g of s.groups) g.members = g.members.filter((m) => m !== id);
  s.groups = s.groups.filter((g) => g.members.length > 0);
  for (const t of s.tickets) t.companions = t.companions.filter((c) => c !== id);
  for (const b of s.bookings) b.companions = b.companions.filter((c) => c !== id);
  if (s.phone) {
    const dropped = new Set<string>();
    for (const inv of s.phone.invites) {
      inv.personIds = inv.personIds.filter((x) => x !== id);
      if ((inv.hostId === id || !inv.personIds.length) && (inv.status === 'pendente' || inv.status === 'aceito')) {
        inv.status = 'recusado';
        dropped.add(inv.id);
      }
    }
    s.commitments = s.commitments.filter((c) => !(c.payload?.inviteId && dropped.has(String(c.payload.inviteId)) && !c.done));
    s.phone.chats = s.phone.chats.filter((c) => c.personId !== id && !(c.groupId && !s.groups.some((g) => g.id === c.groupId)));
  }
  return { ok: true, msg: `${p.name} foi removido(a) da sua lista.` };
}

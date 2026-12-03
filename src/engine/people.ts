// Ajudantes de pessoas (amigos, parentes, conhecidos) sem dependências do
// resto do motor, para poderem ser usados em qualquer lugar.

import type { Person, PersonRole } from './types';

/** Parentesco: entram no grupo "Família", no almoço de domingo e na conversa da família. */
export const FAMILY_ROLES: PersonRole[] = ['pai', 'mae', 'irmao', 'avo', 'tio', 'primo', 'filho'];
export const isFamilyRole = (r: PersonRole) => FAMILY_ROLES.includes(r);
export const isFamily = (p: Pick<Person, 'role'>) => isFamilyRole(p.role);
/** Parentes próximos, que podem dar uma ajuda em dinheiro. */
export const CLOSE_FAMILY: PersonRole[] = ['pai', 'mae', 'irmao', 'avo', 'tio'];

/** Como o personagem chama a pessoa: apelido, ou o primeiro nome. */
export function shortName(p?: Pick<Person, 'name' | 'nickname'> | null): string {
  if (!p) return '';
  return p.nickname?.trim() || p.name.split(' ')[0];
}

/** Cidade onde a pessoa mora (padrão: a cidade de casa do personagem). */
export const personCity = (p: Pick<Person, 'cityId'>, homeCityId: string) => p.cityId ?? homeCityId;

const ROLE_LABELS: Record<PersonRole, [string, string]> = {
  pai: ['Pai', 'Pai'],
  mae: ['Mãe', 'Mãe'],
  irmao: ['Irmão', 'Irmã'],
  avo: ['Avô', 'Avó'],
  tio: ['Tio', 'Tia'],
  primo: ['Primo', 'Prima'],
  filho: ['Filho', 'Filha'],
  parceiro: ['Parceiro', 'Parceira'],
  amigo: ['Amigo', 'Amiga'],
  conhecido: ['Conhecido', 'Conhecida'],
  colega: ['Colega', 'Colega'],
  rival: ['Rival', 'Rival'],
};

/** Nome da relação de acordo com o gênero da pessoa ("Tia", "Primo"...). */
export function roleLabel(role: PersonRole, gender: 'm' | 'f' = 'm') {
  return ROLE_LABELS[role][gender === 'f' ? 1 : 0];
}

/** Relações que o jogador pode escolher ao criar ou editar alguém. */
export const EDITABLE_ROLES: PersonRole[] = ['mae', 'pai', 'irmao', 'avo', 'tio', 'primo', 'amigo', 'conhecido', 'colega', 'rival'];

/** Pai e mãe têm gênero fixo. */
export function genderForRole(role: PersonRole, g: 'm' | 'f'): 'm' | 'f' {
  return role === 'mae' ? 'f' : role === 'pai' ? 'm' : g;
}

export const AVATAR_EMOJIS = [
  '🧔', '👨', '👱‍♂️', '🧑‍🦱', '👨‍🦲', '🧑', '👨‍🦰', '👨‍🦳', '👴', '🧓',
  '👩', '👱‍♀️', '👩‍🦱', '👩‍🦰', '🧑‍🦰', '👩‍🦳', '👵', '🧕', '👧', '👦',
  '🤠', '😎', '🥸', '🤓', '😂', '🦁', '🐯', '🦊', '🐔', '🐶',
];

// Hospedagem SIMULADA: nomes, preços e disponibilidade são fictícios.
import { cityById } from '../data/cities';
import { NEIGHBORHOODS, STAY_NAMES } from '../data/names';
import { createRng, hashSeed } from './rng';
import { DAY, daysBetween, startOfDay } from './time';
import type { Stay } from './types';

const BIG = ['sao-paulo', 'rio', 'brasilia', 'belo-horizonte', 'salvador', 'porto-alegre', 'recife', 'fortaleza', 'curitiba'];
const KIND_BASE = { hotel: 260, pousada: 170, hostel: 75, apartamento: 210 };

export function searchStays(cityId: string, checkIn: number, checkOut: number, guests: number, kind: Stay['kind'] | 'todos' = 'todos'): Omit<Stay, 'id' | 'status'>[] {
  const nights = Math.max(1, daysBetween(checkIn, checkOut));
  const rng = createRng(hashSeed('stay', cityId, startOfDay(checkIn)));
  const mult = BIG.includes(cityId) ? 1.25 : 0.9;
  const out: Omit<Stay, 'id' | 'status'>[] = [];
  for (const k of Object.keys(STAY_NAMES) as Stay['kind'][]) {
    if (kind !== 'todos' && kind !== k) continue;
    for (const name of STAY_NAMES[k]) {
      if (rng.chance(0.25)) continue; // sem disponibilidade
      const nb = rng.pick(NEIGHBORHOODS);
      const distanceKm = nb === 'Perto do estádio' ? Math.round(rng.next() * 15) / 10 + 0.3 : Math.round((2 + rng.next() * 14) * 10) / 10;
      const perGuest = k === 'hostel' ? guests : 1 + (guests - 1) * 0.35;
      const nightly = Math.round(KIND_BASE[k] * mult * perGuest * (0.8 + rng.next() * 0.6) * (nb === 'Área nobre' ? 1.3 : 1));
      out.push({
        cityId,
        name: `${name} — ${cityById(cityId).name}`,
        kind: k,
        neighborhood: nb,
        distanceKm,
        checkIn: startOfDay(checkIn) + 14 * 3600_000,
        checkOut: startOfDay(checkOut) + 11 * 3600_000,
        guests,
        nightly,
        total: nightly * nights,
        rating: Math.round((3.4 + rng.next() * 1.6) * 10) / 10,
      });
    }
  }
  return out.sort((a, b) => a.total - b.total);
}

export const nightsOf = (st: Pick<Stay, 'checkIn' | 'checkOut'>) => Math.max(1, Math.round((startOfDay(st.checkOut) - startOfDay(st.checkIn)) / DAY));

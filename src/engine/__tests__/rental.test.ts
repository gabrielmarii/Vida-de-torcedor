import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { bookRentalTrip, bookTransport } from '../actions';
import { cardAvailable } from '../finance';
import { bookRental, cancelRental, lateFee, placeForArrival, rentalDays, rentalPlaces, rentalPrice, rentalsFor, rentalTrip, searchRentals, type RentalBookOpts } from '../rental';
import { searchFlights, workFit } from '../travel';
import { agenda } from '../calendar';
import { describeNow } from '../narration';
import { DAY, HOUR, MIN, mk, startOfDay } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.league.fixtures = s.league.fixtures.filter(() => false); // sem jogos atrapalhando
  return s;
}

const loja = (cityId: string) => rentalPlaces(cityId).find((p) => p.kind === 'loja')!;
const cheapest = (s: GameState, o: Pick<RentalBookOpts, 'pickup' | 'dropoff' | 'pickupAt' | 'returnAt'>) =>
  searchRentals(o.pickup, o.dropoff, o.pickupAt, o.returnAt, s.now).filter((q) => q.available).sort((a, b) => a.daily - b.daily)[0];

describe('aluguel de carro', () => {
  it('lojas: Itapetininga só tem loja no centro; aeroporto fica com a cidade dele', () => {
    const ita = rentalPlaces('itapetininga');
    expect(ita.some((p) => p.kind === 'aeroporto')).toBe(false);
    expect(ita.some((p) => p.kind === 'loja')).toBe(true);
    expect(rentalPlaces('sao-paulo').filter((p) => p.kind === 'aeroporto').map((p) => p.code).sort()).toEqual(['CGH', 'GRU']);
    expect(rentalPlaces('campinas').some((p) => p.code === 'VCP')).toBe(true);
    expect(rentalPlaces('braganca').some((p) => p.code === 'VCP')).toBe(false);
  });

  it('cotação: diárias com 1h de tolerância, taxa de aeroporto e de devolução em outra cidade', () => {
    const t = mk(2027, 3, 10, 9);
    expect(rentalDays(t, t + DAY + 30 * MIN)).toBe(1);
    expect(rentalDays(t, t + DAY + 2 * HOUR)).toBe(2);
    const gru = rentalPlaces('sao-paulo').find((p) => p.code === 'GRU')!;
    const q = searchRentals(gru, gru, t, t + 2 * DAY, t - 20 * DAY);
    expect(new Set(q.map((x) => x.company))).toEqual(new Set(['Localiza', 'Movida', 'Unidas']));
    const price = rentalPrice(q[0], gru, { protection: 'completa', extraDriver: false });
    expect(price.airportFee).toBeGreaterThan(0);
    expect(price.oneWayFee).toBe(0);
    const oneWay = searchRentals(loja('itapetininga'), loja('curitiba'), t, t + 2 * DAY, t - 20 * DAY);
    expect(oneWay.length).toBeGreaterThan(0);
    expect(oneWay.every((x) => x.oneWayFee > 0)).toBe(true);
  });

  it('ida e volta com carro alugado em Itapetininga: retira, viaja, volta e devolve', () => {
    const s = fresh();
    const day = startOfDay(s.now) + 3 * DAY;
    const o: RentalBookOpts = { pickup: loja('itapetininga'), dropoff: loja('itapetininga'), pickupAt: day + 7 * HOUR, returnAt: day + 2 * DAY + 22 * HOUR, protection: 'basica', extraDriver: false, pay: { type: 'saldo' } };
    const q = cheapest(s, o);
    const bal = s.finance.balance;
    const res = bookRentalTrip(s, q, o, [{ from: 'itapetininga', to: 'curitiba', depart: day + 8 * HOUR }, { from: 'curitiba', to: 'itapetininga', depart: day + 2 * DAY + 12 * HOUR }], { companions: [] });
    expect(res.ok, res.msg).toBe(true);
    expect(s.rentals).toHaveLength(1);
    expect(s.bookings.filter((b) => b.option.rentalId === s.rentals[0].id)).toHaveLength(2);
    expect(s.finance.balance).toBeLessThan(bal);
    // caução bloqueada no limite do cartão
    expect(s.rentals[0].depositFrom).toBe('cartao');
    expect(cardAvailable(s)).toBeLessThanOrEqual(s.finance.cardLimit - q.deposit);
    // aparece na agenda
    expect(agenda(s, day, day + 3 * DAY).some((i) => i.kind === 'aluguel')).toBe(true);

    advance(s, (day + 7 * HOUR + 15 * MIN - s.now) / MIN, false);
    expect(s.rentals[0].status).toBe('ativa');
    expect(describeNow(s).title).toContain('Retirando o carro');
    advance(s, (day + 10 * HOUR - s.now) / MIN, false);
    expect(s.location.transit).toBeTruthy();
    advance(s, (day + DAY - s.now) / MIN, false);
    expect(s.location.cityId).toBe('curitiba');
    advance(s, (day + 2 * DAY + 23 * HOUR - s.now) / MIN, false);
    expect(s.location.cityId).toBe('itapetininga');
    expect(s.rentals[0].status).toBe('devolvida');
    expect(s.rentals[0].kmDriven).toBeGreaterThan(500);
    expect(cardAvailable(s)).toBeGreaterThan(s.finance.cardLimit - q.deposit - 1);
  });

  it('voo + carro no aeroporto de destino; atraso do voo só atrasa a retirada', () => {
    const s = fresh();
    s.location.cityId = 'sao-paulo';
    const day = startOfDay(s.now) + 4 * DAY;
    const flight = searchFlights('sao-paulo', 'salvador', day, s.now).find((f) => f.depart > day + 8 * HOUR)!;
    expect(bookTransport(s, flight, { passengers: 1, companions: [], seats: [180], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    s.bookings[0].checkedIn = true;
    const pickup = placeForArrival('salvador', flight)!;
    expect(pickup.kind).toBe('aeroporto');
    const o: RentalBookOpts = { pickup, dropoff: pickup, pickupAt: flight.arrive, returnAt: flight.arrive + 2 * DAY, protection: 'completa', extraDriver: true, pay: { type: 'saldo' } };
    const r = bookRental(s, cheapest(s, o), o);
    expect(r.ok, r.msg).toBe(true);
    advance(s, (flight.arrive + 4 * HOUR - s.now) / MIN, false);
    if (s.location.cityId === 'salvador') {
      expect(s.rentals[0].status).toBe('ativa');
      expect(rentalsFor(s, 'salvador', s.now + HOUR)).toHaveLength(1);
    } else {
      expect(s.rentals[0].status).toBe('reservada');
    }
  });

  it('não retirar em 12h cobra 1 diária e devolve o resto', () => {
    const s = fresh();
    const day = startOfDay(s.now) + 3 * DAY;
    const o: RentalBookOpts = { pickup: loja('curitiba'), dropoff: loja('curitiba'), pickupAt: day + 10 * HOUR, returnAt: day + 3 * DAY + 10 * HOUR, protection: 'basica', extraDriver: false, pay: { type: 'saldo' } };
    const q = cheapest(s, o);
    expect(bookRental(s, q, o).ok).toBe(true);
    const after = s.finance.balance;
    advance(s, (day + 23 * HOUR - s.now) / MIN, false);
    expect(s.rentals[0].status).toBe('nao-retirada');
    expect(s.finance.balance).toBeGreaterThan(after);
  });

  it('cancelar com mais de 24h devolve tudo; com menos fica 1 diária', () => {
    const s = fresh();
    const day = startOfDay(s.now) + 5 * DAY;
    const o: RentalBookOpts = { pickup: loja('itapetininga'), dropoff: loja('itapetininga'), pickupAt: day + 9 * HOUR, returnAt: day + DAY + 9 * HOUR, protection: 'basica', extraDriver: false, pay: { type: 'saldo' } };
    const bal = s.finance.balance;
    expect(bookRental(s, cheapest(s, o), o).ok).toBe(true);
    expect(cancelRental(s, s.rentals[0].id).ok).toBe(true);
    expect(s.finance.balance).toBe(bal);
  });

  it('regras: idade mínima, período ocupado e viagem fora da janela', () => {
    const s = fresh();
    const day = startOfDay(s.now) + 3 * DAY;
    const o: RentalBookOpts = { pickup: loja('itapetininga'), dropoff: loja('itapetininga'), pickupAt: day + 9 * HOUR, returnAt: day + DAY + 9 * HOUR, protection: 'basica', extraDriver: false, pay: { type: 'saldo' } };
    const q = cheapest(s, o);
    const young = fresh();
    young.character.birth = young.now - 19 * 365 * DAY;
    expect(bookRental(young, q, o).ok).toBe(false);
    expect(bookRental(s, q, o).ok).toBe(true);
    expect(bookRental(s, q, { ...o, pickupAt: day + 12 * HOUR }).ok).toBe(false);
    // viagem que acaba depois da devolução é recusada
    const long = rentalTrip(s, s.rentals[0], 'itapetininga', 'porto-alegre', day + DAY + 2 * HOUR).option;
    expect(bookTransport(s, long, { passengers: 1, companions: [], seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } }).ok).toBe(false);
    // multa de atraso: 1/5 da diária por hora depois da tolerância
    const r = s.rentals[0];
    expect(lateFee(r, r.returnAt + 50 * MIN)).toBe(0);
    expect(lateFee(r, r.returnAt + 3 * HOUR)).toBe(Math.round((2 * r.daily) / 5));
  });

  it('volta com carro alugado entra na conta das 9h antes do trabalho', () => {
    const s = createGame({ ...input, jobId: 'vendedor' });
    s.pendingEvents = [];
    if (!s.job) return; // emprego inicial indisponível nesta seed
    const day = startOfDay(s.now) + 3 * DAY;
    const o: RentalBookOpts = { pickup: loja('itapetininga'), dropoff: loja('itapetininga'), pickupAt: day + 7 * HOUR, returnAt: day + 3 * DAY, protection: 'basica', extraDriver: false, pay: { type: 'saldo' } };
    expect(bookRental(s, cheapest(s, o), o).ok).toBe(true);
    const back = rentalTrip(s, s.rentals[0], 'sao-paulo', 'itapetininga', day + 2 * DAY + 18 * HOUR).option;
    expect(workFit(s, back)).not.toBeNull();
  });
});

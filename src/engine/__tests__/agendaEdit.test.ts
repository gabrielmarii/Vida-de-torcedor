import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { addCommitment, editCommitment, removeCommitment } from '../actions';
import { DAY, MIN, mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'medio',
};

describe('agenda: editar compromisso', () => {
  it('edita título, horário e duração; recusa passado', () => {
    const s = createGame(input);
    expect(addCommitment(s, 'Dentista', 'consulta', s.now + DAY, 60).ok).toBe(true);
    const c = s.commitments[s.commitments.length - 1];
    expect(editCommitment(s, c.id, 'Dentista 2', s.now + 2 * DAY, 90).ok).toBe(true);
    expect(c.title).toBe('Dentista 2');
    expect(c.end - c.start).toBe(90 * MIN);
    expect(editCommitment(s, c.id, 'x', s.now - DAY, 30).ok).toBe(false);
    expect(removeCommitment(s, c.id).ok).toBe(true);
    expect(editCommitment(s, c.id, 'x', s.now + DAY, 30).ok).toBe(false);
  });
});

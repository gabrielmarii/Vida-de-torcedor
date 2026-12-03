import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { addPerson, blankForm, editPerson, personForm, removePerson, socialDaily } from '../social';
import { chatForPerson, chatMembers } from '../phone';
import { familyVisit, hangoutNow } from '../actions';
import { shortName } from '../people';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('editar amigos e parentes', () => {
  it('edita nome, apelido, time e foto e atualiza a conversa do celular', () => {
    const s = createGame(input);
    const mom = s.people.find((p) => p.role === 'mae')!;
    const chat = chatForPerson(s, mom.id);
    const f = { ...personForm(s, mom), name: 'Cida Mariano', nickname: 'Mãezona', clubId: 'corinthians', emoji: '👵' };
    expect(editPerson(s, mom.id, f).ok).toBe(true);
    expect(mom.name).toBe('Cida Mariano');
    expect(shortName(mom)).toBe('Mãezona');
    expect(mom.clubId).toBe('corinthians');
    expect(chat.title).toContain('Mãezona');
    expect(chat.emoji).toBe('👵');
  });

  it('adiciona parentes novos (tia, avó, primo) que entram na família', () => {
    const s = createGame(input);
    const r = addPerson(s, { ...blankForm(s, 'tio'), name: 'Aparecida Souza', gender: 'f' });
    expect(r.ok).toBe(true);
    const tia = s.people.find((p) => p.id === r.id)!;
    expect(tia.role).toBe('tio');
    expect(tia.gender).toBe('f');
    expect(chatMembers(s, { id: 'familia', kind: 'grupo', title: '', emoji: '', messages: [], unread: 0, updatedAt: 0 })).toContain(tia.id);
    expect(addPerson(s, { ...blankForm(s, 'amigo'), name: ' ' }).ok).toBe(false);
    // só uma mãe
    expect(addPerson(s, { ...blankForm(s, 'mae'), name: 'Outra Mãe' }).ok).toBe(false);
  });

  it('quem mora em outra cidade só aparece no programa se você estiver lá', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const r = addPerson(s, { ...blankForm(s, 'primo'), name: 'Juninho Silva', cityId: 'sao-paulo' });
    const res = hangoutNow(s, 'bar', [r.id!]);
    expect(res.ok).toBe(false);
    s.location.cityId = 'sao-paulo';
    s.activity = null;
    expect(familyVisit(s).ok).toBe(true);
  });

  it('remover tira a pessoa de grupos, conversas, acompanhantes e do namoro', () => {
    const s = createGame(input);
    const friend = s.people.find((p) => p.role === 'amigo')!;
    chatForPerson(s, friend.id);
    s.groups.push({ id: 'g1', name: 'Resenha', members: [friend.id], createdAt: s.now });
    s.relationship = { status: 'namorando', partnerId: friend.id, since: s.now };
    expect(removePerson(s, friend.id).ok).toBe(true);
    expect(s.people.some((p) => p.id === friend.id)).toBe(false);
    expect(s.groups.length).toBe(0);
    expect(s.phone.chats.some((c) => c.personId === friend.id)).toBe(false);
    expect(s.relationship.partnerId).toBeNull();
  });

  it('rival escolhido pelo jogador não vira amigo sozinho', () => {
    const s = createGame(input);
    const r = addPerson(s, { ...blankForm(s, 'rival'), name: 'Zé Corneta', clubId: 'corinthians' });
    const p = s.people.find((x) => x.id === r.id)!;
    p.affinity = 80;
    socialDaily(s);
    expect(p.role).toBe('rival');
  });
});

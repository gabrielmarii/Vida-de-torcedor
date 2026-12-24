import { useEffect, useMemo, useState } from 'react';
import { DifficultyPicker } from './Goals';
import type { DifficultyId } from '../../engine/difficulty';
import { Logo, Wordmark } from '../brand';
import { ChevronLeft, ChevronRight, Upload } from 'lucide-react';
import { CITIES, STATES, cityById } from '../../data/cities';
import { CLUBS, SERIE_B_CLUBS, ALL_CLUBS, clubById } from '../../data/clubs';
import { EDU_NAMES, EDU_ORDER, JOBS } from '../../data/jobs';
import { readHall, plusBonus, type HallEntry } from '../../engine/lenda';
import { PERKS, perkLimit } from '../../engine/legado';
import { FINANCIAL_STARTS, MAX_START_MONEY, PERSONALITIES, START_DATE, clampMoney, createGame, startBanks, suggestedBalance } from '../../engine/newGame';
import { ageAt, dateParts, fmtDate, mk } from '../../engine/time';
import { brl } from '../../engine/util';
import type { EducationLevel, FinancialStart, Personality } from '../../engine/types';
import { listSlots, useSlotsUI } from '../../store/saves';
import { importSave, saveNow, useGame } from '../../store/gameStore';
import { Crest } from '../components/ui';
import { ChampClubs, ChampPicker, type ChampChoice } from '../components/ChampPicker';
import { editionLabel, focusDef } from '../../engine/focusCatalog';
import { focusStartYear } from '../../engine/focus';

const AVATARS = ['🧑', '👨', '👩', '🧔', '👱‍♂️', '👱‍♀️', '🧑‍🦱', '👩‍🦱', '👨‍🦲', '👩‍🦰', '🧑‍🦰', '🧕'];
const SKINS = ['#f2d3b1', '#e0b48c', '#c68b5f', '#9c6440', '#6e4428', '#47301c'];

export function CharacterCreation() {
  const setGame = useGame((s) => s.setGame);
  const [step, setStep] = useState(0);
  const [solo, setSolo] = useState(false);
  const [champ, setChamp] = useState<ChampChoice | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [step]); // listas longas: a etapa seguinte abre no topo
  const pickMode = (one: boolean) => { setSolo(one); if (!one) { if (champ) setClub(''); setChamp(null); } };
  const pickChamp = (c: ChampChoice) => { setChamp(c); if (!focusDef(c.key).clubs(c.season).includes(clubId)) setClub(''); };
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  const [gender, setGender] = useState<'m' | 'f' | 'x'>('m');
  const [birth, setBirth] = useState('2000-06-15');
  const [state, setState] = useState('SP');
  const [cityId, setCity] = useState('itapetininga');
  const [avatar, setAvatar] = useState(0);
  const [skin, setSkin] = useState(2);
  const [clubId, setClub] = useState('');
  const [financial, setFinancial] = useState<FinancialStart>('medio');
  const [education, setEducation] = useState<EducationLevel>('medio');
  const [jobId, setJob] = useState<string | null>('aux-adm');
  const [personality, setPersonality] = useState<Personality>('equilibrado');
  const [difficulty, setDifficulty] = useState<DifficultyId>('realista');
  const [legacy, setLegacy] = useState<HallEntry | null>(null);
  const hall = useMemo(() => readHall(), []);
  const [perks, setPerks] = useState<string[]>(['caixa']);
  const togglePerk = (id: string) => setPerks((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= perkLimit((legacy?.gen ?? 1) + 1) ? x : [...x, id]));
  const pickLegacy = (h: HallEntry | null) => { setLegacy(h); if (h) { setLast(h.name.split(' ').slice(1).join(' ') || h.name); if (!champ) setClub(h.clubId); } };
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState(false);

  const birthTs = useMemo(() => {
    const [y, m, d] = birth.split('-').map(Number);
    return mk(y || 2000, m || 1, d || 1);
  }, [birth]);
  // só um campeonato: o relógio começa uma semana antes do primeiro jogo dele
  const startDate = champ ? mk(focusStartYear(champ.key, champ.season), 6, 30) : START_DATE;
  const age = ageAt(birthTs, startDate);
  const [balance, setBalance] = useState<number | null>(null); // null = do perfil
  const [savings, setSavings] = useState<number | null>(null);
  const [bankId, setBankId] = useState('caixa');
  const jobs = JOBS.filter((j) => EDU_ORDER.indexOf(j.education) <= EDU_ORDER.indexOf(education));

  const selJob = jobId ? jobs.find((j) => j.id === jobId) ?? null : null;
  const banks = startBanks(financial, selJob?.salary ?? null);
  const bank = banks.some((b) => b.id === bankId) ? bankId : 'caixa';
  const bal = balance ?? FINANCIAL_STARTS[financial].balance;
  const sav = savings ?? FINANCIAL_STARTS[financial].savings;
  const steps = ['Modo de jogo', 'Identidade', 'Origem', 'Aparência', 'Time do coração', 'Vida'];
  const valid = [
    !solo || !!champ,
    firstName.trim().length >= 2 && lastName.trim().length >= 2 && age >= 16 && age <= 80,
    !!cityId,
    true,
    !!clubId,
    true,
  ];

  const start = () => {
    const g = createGame({
      firstName, lastName, birth: birthTs, homeCityId: cityId, country: 'Brasil',
      avatar: { emoji: AVATARS[avatar], skin, hair: 0 }, gender, clubId, financial, balance: bal, savings: sav, bankId: bank,
      jobId: jobId && jobs.some((j) => j.id === jobId) ? jobId : null, personality, education, difficulty, ...(legacy ? { legacy, perks } : {}), ...(champ ? { focus: champ } : {}),
    });
    setGame(g);
    void saveNow();
  };

  return (
    <div className="creation">
      <header className="creation-head">
        <Logo size={76} />
        <h1 className="sr-only">Minha Vida, Meu Futebol</h1>
        <Wordmark size="lg" />
        <p className="muted" style={{ margin: 0, maxWidth: 420 }}>Crie seu torcedor. Trabalhe, viva e acompanhe seu time por onde ele for.</p>
      </header>
      {listSlots().length > 0 && <button className="btn" style={{ alignSelf: 'center' }} onClick={() => { useSlotsUI.getState().setCreating(false); useSlotsUI.getState().setOpen(true); }}>← Meus jogos</button>}
      <div className="steps">{steps.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}</div>
      <div className="card">
        <div className="card-title"><h3>{step + 1}. {steps[step]}</h3><span className="aside">{step + 1}/{steps.length}</span></div>

        {step === 0 && (
          <div className="stack">
            <div className="grid g2 collapse">
              <button type="button" className={`option-card ${solo ? '' : 'on'}`} aria-pressed={!solo} onClick={() => pickMode(false)}>
                <div className="bold">Vida completa</div>
                <div className="small muted">Todos os campeonatos no mesmo calendário, com um time das Séries A ou B.</div>
              </button>
              <button type="button" className={`option-card ${solo ? 'on' : ''}`} aria-pressed={solo} onClick={() => pickMode(true)}>
                <div className="bold">Só um campeonato</div>
                <div className="small muted">Escolha qualquer campeonato do jogo e viva ele do começo ao título.</div>
              </button>
            </div>
            {solo && <ChampPicker value={champ} onChange={pickChamp} />}
          </div>
        )}

        {step === 1 && (
          <div className="stack">
            {hall.length > 0 && (
              <div className="field"><label>🏆 Jogo Novo+ (herdar um legado)</label>
                <select className="input" value={legacy ? String(hall.indexOf(legacy)) : ''} onChange={(e) => pickLegacy(e.target.value === '' ? null : hall[Number(e.target.value)])}>
                  <option value="">Começar do zero</option>
                  {hall.map((h, i) => <option key={i} value={i}>Herdeiro de {h.name} ({h.when})</option>)}
                </select>
                {legacy && <p className="tiny gold" style={{ margin: '4px 0 0' }}>{plusBonus(legacy).label}. O Modo Lenda já começa liberado.</p>}
                {legacy && (
                  <div style={{ marginTop: 6 }}>
                    <div className="tiny muted">Escolha até {perkLimit(legacy.gen + 1)} heranças ({perks.length}/{perkLimit(legacy.gen + 1)}):</div>
                    <div className="chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {PERKS.map((p) => <button key={p.id} type="button" title={p.desc} className={`chip${perks.includes(p.id) ? ' on' : ''}`} onClick={() => togglePerk(p.id)}>{p.emoji} {p.name}</button>)}
                    </div>
                    <div className="tiny dim">{perks.map((id) => PERKS.find((p) => p.id === id)?.desc).filter(Boolean).join(' • ')}</div>
                  </div>
                )}
              </div>
            )}
            <div className="grid g2 collapse">
              <div className="field"><label>Nome</label><input className="input" value={firstName} onChange={(e) => setFirst(e.target.value)} placeholder="Ex.: Gabriel" maxLength={24} /></div>
              <div className="field"><label>Sobrenome</label><input className="input" value={lastName} onChange={(e) => setLast(e.target.value)} placeholder="Ex.: Mariano" maxLength={30} /></div>
            </div>
            <div className="grid g2 collapse">
              <div className="field">
                <label>Data de nascimento</label>
                <input className="input" type="date" value={birth} min="1946-01-01" max="2010-12-31" onChange={(e) => setBirth(e.target.value)} />
              </div>
              <div className="field">
                <label>Idade no início do jogo</label>
                <input className="input" type="number" min={16} max={80} value={age} onChange={(e) => {
                  const a = Number(e.target.value);
                  const { m, d } = dateParts(birthTs);
                  const y = dateParts(startDate).y - a - 1;
                  setBirth(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
                }} />
              </div>
            </div>
            <div className="field">
              <label>Gênero</label>
              <div className="seg">
                {([['m', 'Masculino'], ['f', 'Feminino'], ['x', 'Prefiro não dizer']] as const).map(([id, l]) => (
                  <button key={id} className={gender === id ? 'on' : ''} onClick={() => setGender(id)}>{l}</button>
                ))}
              </div>
            </div>
            <p className="small muted" style={{ margin: 0 }}>{champ ? `O jogo começa uma semana antes da estreia (${focusDef(champ.key).name} ${editionLabel(champ.key, champ.season)}).` : `O jogo começa em ${fmtDate(START_DATE)}.`} Seu aniversário será comemorado todo ano e a idade avança com o calendário.</p>
          </div>
        )}

        {step === 2 && (
          <div className="stack">
            <div className="grid g3 collapse">
              <div className="field"><label>País</label><select className="input" value="Brasil" disabled><option>Brasil</option></select></div>
              <div className="field">
                <label>Estado</label>
                <select className="input" value={state} onChange={(e) => { setState(e.target.value); setCity(CITIES.find((c) => c.state === e.target.value)!.id); }}>
                  {STATES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Cidade</label>
                <select className="input" value={cityId} onChange={(e) => setCity(e.target.value)}>
                  {CITIES.filter((c) => c.state === state).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="notice">
              <span>📍</span>
              <div className="small">
                {cityById(cityId).name} — aeroporto(s): {cityById(cityId).airports.map((a) => a.code).join(', ')} • {cityById(cityId).busStation}.
                <br />Clubes da cidade: {ALL_CLUBS.filter((c) => c.cityId === cityId).map((c) => c.name).join(', ') || 'nenhum clube profissional (você vai viajar bastante!)'}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="stack">
            <div className="row" style={{ justifyContent: 'center' }}>
              <div className="avatar lg" style={{ background: SKINS[skin] }}>{AVATARS[avatar]}</div>
            </div>
            <div className="field"><label>Avatar</label>
              <div className="row wrap">{AVATARS.map((a, i) => <button key={a} className={`chip ${avatar === i ? 'on' : ''}`} style={{ fontSize: 22 }} onClick={() => setAvatar(i)}>{a}</button>)}</div>
            </div>
            <div className="field"><label>Cor de fundo</label>
              <div className="row wrap">{SKINS.map((c, i) => <button key={c} aria-label={`cor ${i + 1}`} onClick={() => setSkin(i)} style={{ width: 34, height: 34, borderRadius: 99, background: c, border: skin === i ? '3px solid var(--accent)' : '2px solid var(--line2)' }} />)}</div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="stack">
            {champ ? <ChampClubs choice={champ} value={clubId} onChange={setClub} /> : <>
            <div className="tiny muted bold">Série A</div>
            <div className="club-pick">
              {CLUBS.map((c) => (
                <button key={c.id} className={clubId === c.id ? 'on' : ''} onClick={() => setClub(c.id)}>
                  <Crest clubId={c.id} size={44} />
                  {c.name}
                </button>
              ))}
            </div>
            <div className="tiny muted bold">Série B</div>
            <div className="club-pick">
              {SERIE_B_CLUBS.map((c) => (
                <button key={c.id} className={clubId === c.id ? 'on' : ''} onClick={() => setClub(c.id)}>
                  <Crest clubId={c.id} size={44} />
                  {c.name}
                </button>
              ))}
            </div>
            </>}
            {clubId && (
              <div className="notice good">
                <span>🏟️</span>
                <div className="small">{clubById(clubId).name} manda seus jogos no {clubById(clubId).stadium} ({cityById(clubById(clubId).cityId).name}). Capacidade: {clubById(clubId).capacity.toLocaleString('pt-BR')}.</div>
              </div>
            )}
            <p className="tiny dim" style={{ margin: 0 }}>Clubes, cidades e estádios reais{champ ? '' : ' (base Séries A e B 2026)'}. Escudos estilizados, elencos, treinadores, diretoria e resultados são simulados pelo jogo.</p>
          </div>
        )}

        {step === 5 && (
          <div className="stack">
            <div className="field"><label>Modo de jogo</label>
              <DifficultyPicker value={difficulty} onChange={setDifficulty} />
              <p className="tiny dim" style={{ margin: '4px 0 0' }}>Dá para mudar depois em Perfil › Jogo.</p>
            </div>
            <div className="field"><label>Situação financeira inicial</label>
              <div className="grid g3 collapse">
                {(Object.keys(FINANCIAL_STARTS) as FinancialStart[]).map((k) => (
                  <button key={k} className={`option-card ${financial === k ? 'on' : ''}`} onClick={() => { setFinancial(k); setBalance(null); setSavings(null); }}>
                    <div className="bold">{FINANCIAL_STARTS[k].label}</div>
                    <div className="small muted">{FINANCIAL_STARTS[k].desc}</div>
                    <div className="small gold" style={{ marginTop: 6 }}>Saldo {brl(FINANCIAL_STARTS[k].balance)} • Poupança {brl(FINANCIAL_STARTS[k].savings)}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid g2 collapse">
              <div className="field"><label>Escolaridade</label>
                <select className="input" value={education} onChange={(e) => setEducation(e.target.value as EducationLevel)}>
                  {EDU_ORDER.map((l) => <option key={l} value={l}>{EDU_NAMES[l]}</option>)}
                </select>
              </div>
              <div className="field"><label>Profissão inicial</label>
                <select className="input" value={jobId ?? ''} onChange={(e) => setJob(e.target.value || null)}>
                  <option value="">Desempregado (procurar depois)</option>
                  {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} — {brl(j.salary)} • {j.days.length}d • {j.sector}</option>)}
                </select>
              </div>
            </div>
            <div className="field"><label>Saldo inicial na conta</label>
              <div className="row wrap" style={{ gap: 6 }}>
                {[0, 500, 2000, 5000, 10000, 25000, 50000].map((v) => (
                  <button key={v} className={`chip ${bal === v ? 'on' : ''}`} onClick={() => setBalance(v)}>{brl(v)}</button>
                ))}
                <button className="chip" onClick={() => setBalance(suggestedBalance(selJob?.salary ?? null))}>✨ Sugerido: {brl(suggestedBalance(selJob?.salary ?? null))}</button>
              </div>
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <label className="tiny dim" style={{ flex: 1 }}>Saldo (R$)<input className="input" type="number" inputMode="numeric" min={0} max={MAX_START_MONEY} step={100} value={bal} onChange={(e) => setBalance(clampMoney(Number(e.target.value)))} /></label>
                <label className="tiny dim" style={{ flex: 1 }}>Poupança (R$)<input className="input" type="number" inputMode="numeric" min={0} max={MAX_START_MONEY} step={100} value={sav} onChange={(e) => setSavings(clampMoney(Number(e.target.value)))} /></label>
              </div>
              <p className="tiny dim" style={{ margin: '4px 0 0' }}>Saldo e poupança (até {brl(MAX_START_MONEY)} cada). O perfil acima define moradia e limite do cartão.</p>
            </div>
            <div className="field"><label>Banco principal (onde o salário cai)</label>
              <select className="input" value={bank} onChange={(e) => setBankId(e.target.value)}>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.fee ? `tarifa ${brl(b.fee)}/mês` : 'sem tarifa'}</option>)}
              </select>
              {selJob && <p className="tiny dim" style={{ margin: '4px 0 0' }}>{selJob.perks?.length ? `Benefícios: ${selJob.perks.join(', ')}.` : ''}{selJob.vr ? ` Vale-refeição de ${brl(selJob.vr)} por mês.` : ''}</p>}
            </div>
            <div className="field"><label>Personalidade</label>
              <div className="grid auto-sm">
                {(Object.keys(PERSONALITIES) as Personality[]).map((k) => (
                  <button key={k} className={`option-card ${personality === k ? 'on' : ''}`} onClick={() => setPersonality(k)}>
                    <div className="bold">{PERSONALITIES[k].label}</div>
                    <div className="tiny muted">{PERSONALITIES[k].desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <hr className="sep" />
        <div className="row between">
          <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={16} /> Voltar</button>
          {step < steps.length - 1 ? (
            <button className="btn primary" disabled={!valid[step]} onClick={() => setStep(step + 1)}>Avançar <ChevronRight size={16} /></button>
          ) : (
            <button className="btn primary" onClick={start}>Começar minha vida ⚽</button>
          )}
        </div>
        {step === 1 && !valid[1] && (firstName || lastName) && <p className="tiny warn">Preencha nome e sobrenome (mín. 2 letras) e uma idade entre 16 e 80 anos.</p>}
      </div>

      <details className="card flat mt">
        <summary className="small muted" style={{ cursor: 'pointer' }}>Já tem um jogo exportado? Importar save</summary>
        <textarea className="input mt" rows={3} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Cole aqui o texto do save" />
        <button className="btn mt" onClick={async () => setImportErr(!await importSave(importText))}><Upload size={16} /> Importar</button>
        {importErr && <p className="tiny bad">Save inválido.</p>}
      </details>
    </div>
  );
}

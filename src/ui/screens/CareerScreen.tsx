import { useState } from 'react';
import { Tip } from '../tips';
import { Trophy } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import {
  AGENTS, ATTRS, DRILLS, POSITIONS, ROLE_NAME, SCOUT_STARS, TIER_NAME, VENUES, BASE_CATEGORY, posDef, venueById,
  type AttrId, type Pos, type VenueId,
} from '../../data/career';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { condDef } from '../../data/health';
import {
  acceptOffer, agentOf, askLeave, cancelEnroll, cancelPeneira, careerMaxAge, careerMinAge, careerView, counterOffer, declineOffer, enroll,
  fireAgent, hireAgent, overallOf, peneiraOdds, refreshPeneiras, requestTransfer, retire, rivalInPosition, roleOf, salaryNet, sessionsToday,
  signUpPeneira, startCareer, terminateContract, tierOf, totals, trainSolo, transferWindowOpen, ageOf,
  type CareerOffer, type CareerState, type MatchRow,
} from '../../engine/career';
import { playVarzea } from '../../engine/careerPlay';
import { autoCfg, setAuto, type AutoFocus, type AutoMoves } from '../../engine/careerAuto';
import { active as activeConds } from '../../engine/health';
import { conflictsWithWork } from '../../engine/actions';
import { DAY, fmtDate, fmtDateTime, fmtShortDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { Bar, Card, Crest, Empty, Modal, Notice, Seg, SimTag, Stat, Tabs } from '../components/ui';
import '../career.css';

type Sub = 'resumo' | 'treino' | 'clubes' | 'contrato' | 'jogos' | 'historia';

const STAGE: Record<string, string> = { nenhum: 'Sem carreira', amador: 'Amador', base: 'Categoria de base', pro: 'Profissional', livre: 'Agente livre', aposentado: 'Aposentado' };

function useGuard() {
  const g = useGame((s) => s.game)!;
  const [confirm, setConfirm] = useState<{ label: string; fn: () => void } | null>(null);
  const guard = (label: string, minutes: number, fn: () => void) => (conflictsWithWork(g, minutes) ? setConfirm({ label, fn }) : fn());
  const modal = confirm && (
    <Modal title="Conflito com o trabalho" onClose={() => setConfirm(null)}>
      <p>"{confirm.label}" cai no horário do expediente e conta como falta. Continuar?</p>
      <div className="row"><button className="btn danger" onClick={() => { confirm.fn(); setConfirm(null); }}>Sim, ir mesmo assim</button><button className="btn" onClick={() => setConfirm(null)}>Cancelar</button></div>
    </Modal>
  );
  return { guard, modal };
}

const ratingTone = (r: number) => (r >= 7.5 ? 'good' : r >= 6.2 ? '' : 'bad');
const injuryOf = (g: GameState) => activeConds(g).find((c) => condDef(c.defId).kind === 'lesao' && condDef(c.defId).noExercise);

export function CareerScreen() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const c = careerView(g);
  const [sub, setSub] = useState<Sub>((nav.params?.career as Sub) ?? 'resumo');
  if (c.stage === 'nenhum') return <StartCareer />;
  const pending = c.offers.filter((o) => g.now <= o.expires).length;
  return (
    <div className="stack">
      <Tabs value={sub} onChange={setSub} tabs={[
        { id: 'resumo', label: 'Resumo' }, { id: 'treino', label: 'Treino' }, { id: 'clubes', label: pending ? `Clubes (${pending})` : 'Clubes' },
        { id: 'contrato', label: 'Contrato' }, { id: 'jogos', label: 'Jogos' }, { id: 'historia', label: 'História' },
      ]} />
      {sub === 'resumo' && <Summary go={setSub} />}
      {sub === 'treino' && <Training />}
      {sub === 'clubes' && <Clubs />}
      {sub === 'contrato' && <ContractTab />}
      {sub === 'jogos' && <Games />}
      {sub === 'historia' && <History />}
    </div>
  );
}

// ---------- Começo ----------

function StartCareer() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [pos, setPos] = useState<Pos>('MEI');
  const [foot, setFoot] = useState<'d' | 'e'>('d');
  const age = ageOf(g);
  const heart = clubById(g.character.clubId);
  const can = age >= careerMinAge && age <= careerMaxAge;
  return (
    <div className="stack">
      <section className="cr-hero">
        <div className="cr-ball">⚽</div>
        <div className="grow">
          <div className="upper tiny banner-kicker">Modo Carreira</div>
          <h2 className="page-title">Do bairro ao profissional</h2>
          <Tip className="small muted" style={{ margin: '6px 0 0' }}>Treine, jogue na várzea, encare peneiras, entre numa base, assine o primeiro contrato e escreva sua história em campo. Cada escolha muda sua vida: dinheiro, saúde, amizades, trabalho, cidade e até o seu time do coração ({heart.name}).</Tip>
        </div>
      </section>
      {!can && <Notice tone="warn">Você tem {age} anos. A carreira profissional começa entre {careerMinAge} e {careerMaxAge} anos.</Notice>}
      <Card title="Escolha sua posição" icon={<span>🎽</span>}>
        <div className="grid auto-sm">
          {POSITIONS.map((p) => (
            <button key={p.id} className={`option-card ${pos === p.id ? 'on' : ''}`} onClick={() => setPos(p.id)}>
              <div className="bold small">{p.emoji} {p.name}</div>
              <div className="tiny muted">{p.desc}</div>
            </button>
          ))}
        </div>
        <div className="row mt" style={{ alignItems: 'center', gap: 10 }}>
          <span className="small">Perna boa:</span>
          <Seg value={foot} onChange={setFoot} options={[{ id: 'd', label: 'Destro' }, { id: 'e', label: 'Canhoto' }]} />
        </div>
      </Card>
      <Tip as="div"><Card title="Como funciona" icon={<span>📖</span>}>
        <ul className="small muted cr-list">
          <li><b>Amador:</b> treine por conta, em escolinha ou academia de futebol, e jogue na várzea para ser visto.</li>
          <li><b>Peneiras:</b> clubes reais fazem testes em suas cidades. Você precisa chegar lá (Viagens) em forma e descansado.</li>
          <li><b>Base e profissional:</b> contrato, salário, treinos na agenda, jogos de verdade do campeonato, nota a cada partida.</li>
          <li><b>Consequências:</b> faltar treino, noitadas, brigas com o treinador, lesões graves, salário atrasado e propostas suspeitas mudam seu futuro.</li>
          <li><b>Idade pesa:</b> quanto mais cedo você começa, maior o potencial. Depois dos 30 o corpo cobra.</li>
        </ul>
        <SimTag>peneiras, contratos e salários são simulados</SimTag>
      </Card></Tip>
      <button className="btn primary lg" disabled={!can} onClick={() => run((s) => startCareer(s, pos, foot))}>Começar a carreira como {posDef(pos).name.toLowerCase()}</button>
    </div>
  );
}

// ---------- Resumo ----------

function AttrBars({ c }: { c: CareerState }) {
  const pd = posDef(c.pos);
  const list = ATTRS.filter((a) => a.id !== 'goleiro' || c.pos === 'GOL');
  return (
    <div className="cr-attrs">
      {list.map((a) => {
        const v = c.attrs[a.id];
        const key = pd.w[a.id] >= 0.15;
        return (
          <div key={a.id} className="cr-attr">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="small">{a.emoji} {a.name}{key && <span className="chip tiny on" style={{ marginLeft: 6 }}>chave</span>}</span>
              <b>{Math.round(v)}</b>
            </div>
            <Bar value={v} tone={v >= 75 ? 'good' : v >= 50 ? 'gold' : 'warn'} thin />
          </div>
        );
      })}
    </div>
  );
}

function Summary({ go }: { go: (s: Sub) => void }) {
  const g = useGame((s) => s.game)!;
  const c = careerView(g);
  const ovr = overallOf(c.attrs, c.pos);
  const pd = posDef(c.pos);
  const age = ageOf(g);
  const inj = injuryOf(g);
  const k = c.contract;
  const role = k ? roleOf(g) : null;
  const next = g.commitments.filter((x) => !x.done && x.payload?.career && x.start > g.now).sort((a, b) => a.start - b.start).slice(0, 5);
  const pending = c.offers.filter((o) => g.now <= o.expires && !(o.note.startsWith('Resposta em') && g.now < o.expires - 20 * DAY));
  const stars = SCOUT_STARS(c.pot);
  if (c.stage === 'aposentado') return <Retired />;
  return (
    <div className="stack">
      <section className="cr-hero">
        <div className="cr-ovr"><span>{ovr}</span><small>nota</small></div>
        <div className="grow">
          <div className="upper tiny banner-kicker">{STAGE[c.stage]}{k ? ` • ${k.kind === 'base' ? BASE_CATEGORY(age) : k.kind === 'emprestimo' ? 'Emprestado' : 'Profissional'}` : ''}</div>
          <h2 className="page-title">{g.character.firstName} {g.character.lastName}</h2>
          <div className="small muted">{pd.emoji} {pd.name} • {age} anos • perna {c.foot === 'd' ? 'direita' : 'esquerda'}</div>
          <div className="small" title="Palpite do olheiro: o teto real é oculto">Potencial (palpite do olheiro): {'⭐'.repeat(stars)}{'☆'.repeat(5 - stars)}</div>
        </div>
        {k && <Crest clubId={k.clubId} size={54} />}
      </section>
      <AutoCard />
      {inj && <Notice tone="bad" icon={<span>🩼</span>}>{condDef(inj.defId).name}: sem treino e sem jogo até {fmtDate(inj.until)}. Cuide em Perfil › Saúde.</Notice>}
      {c.suspended > 0 && <Notice tone="warn" icon={<span>🟥</span>}>Suspenso por {c.suspended} jogo(s).</Notice>}
      {pending.length > 0 && <Notice tone="good" icon={<span>📬</span>}><b>{pending.length} proposta(s)</b> à espera. <button className="btn sm" onClick={() => go('clubes')}>Ver propostas</button></Notice>}
      {c.owed > 0 && <Notice tone="bad" icon={<span>⏳</span>}>Salários atrasados: {brl(c.owed)}.</Notice>}
      <div className="grid g4">
        <Stat label="Fama" value={Math.round(c.fame)} sub="reconhecimento" tone="gold" />
        <Stat label="Confiança do técnico" value={Math.round(c.trust)} sub={role ? ROLE_NAME[role] : 'sem clube'} />
        <Stat label="Ritmo de jogo" value={Math.round(c.forma)} sub="joga, cresce" />
        <Stat label="Condicionamento" value={Math.round(g.health?.fitness ?? 0)} sub="Perfil › Saúde" />
      </div>
      <Card title="Atributos" icon={<span>📊</span>} aside={<span className="tiny muted">chave = pesa na sua posição</span>}>
        <AttrBars c={c} />
      </Card>
      <Card title="Próximos compromissos" icon={<span>📅</span>} aside={<button className="btn sm" onClick={() => go('treino')}>Treinar</button>}>
        {next.length === 0 ? <Empty>{k ? 'Sem treinos marcados (folga ou férias coletivas).' : 'Sem compromissos de clube. Treine, jogue na várzea e vá às peneiras.'}</Empty> : (
          <div className="stack" style={{ gap: 6 }}>
            {next.map((x) => (
              <div key={x.id} className="row cr-line">
                <span className="grow small">{x.title}</span>
                <span className="tiny muted">{fmtShortDate(x.start)} • {fmtTime(x.start)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      {!k && <Card title="Próximo passo" icon={<span>🧭</span>}>
        <p className="small muted" style={{ marginTop: 0 }}>{c.peneiras.length ? 'Há peneiras abertas. Treine até chegar em boa nota e inscreva-se.' : 'Treine para subir a nota e aguarde novas peneiras.'}</p>
        <button className="btn primary" onClick={() => go('clubes')}>Ver peneiras e propostas</button>
      </Card>}
    </div>
  );
}

function AutoCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = careerView(g);
  const a = c.auto ?? { on: true, focus: 'equilibrado' as AutoFocus, moves: 'melhor' as AutoMoves, peneiras: true };
  const set = (p: Parameters<typeof setAuto>[1]) => run((s) => { autoCfg(s.career!); return setAuto(s, p); });
  return (
    <Card title="Automático" icon={<span>🤖</span>} aside={<button className={`btn sm ${a.on ? 'primary' : ''}`} onClick={() => set({ on: !a.on })}>{a.on ? 'Ligado' : 'Desligado'}</button>}>
      <p className="small muted" style={{ marginTop: 0 }}>
        {a.on ? 'Treinos, propostas, peneiras e jogos rolam sozinhos. Você só decide nos lances importantes (lesão grave, empresário duvidoso).' : 'Você cuida de tudo à mão: treinos, propostas e peneiras.'}
      </p>
      {a.on && (
        <div className="stack" style={{ gap: 8 }}>
          <div><div className="tiny muted">Foco do treino</div>
            <Seg value={a.focus} onChange={(v) => set({ focus: v })} options={[{ id: 'equilibrado', label: 'Equilibrado' }, { id: 'posicao', label: 'Posição' }, { id: 'fisico', label: 'Físico' }, { id: 'tecnico', label: 'Técnico' }]} /></div>
          <div><div className="tiny muted">Propostas</div>
            <Seg value={a.moves} onChange={(v) => set({ moves: v })} options={[{ id: 'melhor', label: 'Aceitar as melhores' }, { id: 'ficar', label: 'Ficar onde estou' }]} /></div>
          <div><div className="tiny muted">Peneiras (sem clube)</div>
            <Seg value={a.peneiras ? 1 : 0} onChange={(v) => set({ peneiras: v === 1 })} options={[{ id: 1, label: 'Inscrever sozinho' }, { id: 0, label: 'Eu escolho' }]} /></div>
          {a.last && <div className="small"><b>Última semana:</b> {a.last.text}</div>}
        </div>
      )}
    </Card>
  );
}

// ---------- Treino ----------

function Training() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = careerView(g);
  const { guard, modal } = useGuard();
  const metro = cityById(g.character.homeCityId).metro;
  const [venue, setVenue] = useState<VenueId>(c.contract ? 'rua' : c.enrolled ?? 'rua');
  const today = sessionsToday(g);
  const venues = VENUES.filter((v) => (c.contract ? v.id === 'rua' || v.id === 'personal' : true));
  const v = venueById(venue);
  const drills = DRILLS.filter((d) => !d.gk || c.pos === 'GOL');
  const sched = g.commitments.filter((x) => !x.done && x.payload?.career === 'treino').sort((a, b) => a.start - b.start).slice(0, 6);
  const [leave, setLeave] = useState(2);
  if (c.stage === 'aposentado') return <Retired />;
  return (
    <div className="stack">
      {modal}
      {c.contract && (
        <Card title="Agenda do clube" icon={<span>🏟️</span>}>
          <Tip className="small muted" style={{ marginTop: 0 }}>Os treinos do {clubById(c.contract.clubId).name} entram sozinhos na agenda. Esteja na cidade e descansado. Faltar derruba a confiança e gera multa.</Tip>
          {sched.length === 0 ? <Empty>Sem treinos próximos (folga, férias coletivas ou fim de semana).</Empty> : sched.map((x) => (
            <div key={x.id} className="row cr-line"><span className="grow small">{x.title}</span><span className="tiny muted">{fmtShortDate(x.start)} • {fmtTime(x.start)}</span></div>
          ))}
          <div className="row wrap mt" style={{ alignItems: 'center', gap: 8 }}>
            <span className="small">Pedir dispensa (viagem, família):</span>
            <Seg value={leave} onChange={setLeave} options={[1, 2, 3, 5].map((n) => ({ id: n, label: `${n}d` }))} />
            <button className="btn sm" onClick={() => run((s) => askLeave(s, leave))}>Pedir</button>
          </div>
          {c.leaveUntil && c.leaveUntil > g.now && <div className="tiny good">Dispensa aprovada até {fmtDate(c.leaveUntil - DAY)}.</div>}
        </Card>
      )}
      {!c.contract && (
        <Card title="Onde treinar" icon={<span>📍</span>}>
          <div className="grid auto-sm">
            {venues.map((x) => {
              const locked = !!x.metro && !metro;
              const enrolled = c.enrolled === x.id;
              return (
                <button key={x.id} className={`option-card ${venue === x.id ? 'on' : ''}`} disabled={locked} onClick={() => setVenue(x.id)}>
                  <div className="bold small">{x.emoji} {x.name}{enrolled && <span className="chip tiny on" style={{ marginLeft: 6 }}>matriculado</span>}</div>
                  <div className="tiny muted">{x.desc}</div>
                  <div className="tiny gold">{x.monthly ? `${brl(x.monthly)}/mês` : x.session ? `${brl(x.session)}/sessão` : 'Grátis'} • rende {Math.round(x.quality * 100)}%{locked ? ' • só cidade grande' : ''}</div>
                </button>
              );
            })}
          </div>
          {v.monthly > 0 && (
            <div className="row mt" style={{ gap: 8 }}>
              {c.enrolled === v.id
                ? <button className="btn" onClick={() => run((s) => cancelEnroll(s))}>Cancelar matrícula</button>
                : <button className="btn primary" onClick={() => run((s) => enroll(s, v.id))}>Matricular ({brl(v.monthly)}/mês)</button>}
            </div>
          )}
        </Card>
      )}
      <Card title="Treino individual" icon={<span>💪</span>} aside={<span className="tiny muted">hoje: {today}/3 • {v.name}</span>}>
        <div className="grid auto-sm">
          {drills.map((d) => (
            <button key={d.id} className="option-card" onClick={() => guard(d.name, d.minutes + 25, () => run((s) => trainSolo(s, d.id, venue)))}>
              <div className="bold small">{d.emoji} {d.name}</div>
              <div className="tiny muted">{d.desc}</div>
              <div className="tiny">{(Object.keys(d.w) as AttrId[]).slice(0, 3).map((a) => ATTRS.find((x) => x.id === a)!.emoji).join(' ')} • {d.minutes} min{v.session ? ` • ${brl(v.session)}` : ''}</div>
            </button>
          ))}
        </div>
        <Tip className="tiny dim">Dormir bem, comer e estar em forma aumenta o ganho. Mais de dois treinos por dia rende menos e arrisca lesão.</Tip>
      </Card>
      {!c.contract && (
        <Card title="Pelada e várzea" icon={<span>🥅</span>} aside={<span className="tiny muted">3 por semana</span>}>
          <Tip className="small muted" style={{ marginTop: 0 }}>Jogo de verdade, sem treinador. Dá ritmo, rende um bicho e às vezes tem olheiro na beira do campo.</Tip>
          <button className="btn primary" onClick={() => guard('Jogo de várzea', 130, () => run((s) => playVarzea(s)))}>Jogar uma várzea (2h)</button>
        </Card>
      )}
    </div>
  );
}

// ---------- Clubes: peneiras, propostas e empresário ----------

function Clubs() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const act = useGame((s) => s.act);
  const nav = useNav();
  const c = careerView(g);
  const [fresh, setFresh] = useState(false);
  const showPeneiras = c.stage === 'amador' || c.stage === 'livre';
  if (showPeneiras && !fresh && c.peneiras.length < 3) { setFresh(true); act((s) => refreshPeneiras(s)); }
  const offers = c.offers.filter((o) => g.now <= o.expires).sort((a, b) => a.expires - b.expires);
  const ag = agentOf(c);
  return (
    <div className="stack">
      <Card title="Propostas" icon={<span>📬</span>} aside={!transferWindowOpen(g) && c.contract ? <span className="tiny muted">janela fecha: só jan/jul</span> : undefined}>
        {offers.length === 0 ? <Empty>Nenhuma proposta no momento. Jogue bem, apareça e vá às peneiras.</Empty> : (
          <div className="stack" style={{ gap: 10 }}>{offers.map((o) => <OfferCard key={o.id} o={o} g={g} run={run} />)}</div>
        )}
      </Card>
      {showPeneiras && (
        <Card title="Peneiras abertas" icon={<span>📝</span>} aside={<SimTag />}>
          <Tip className="small muted" style={{ marginTop: 0 }}>Os clubes são reais; datas, taxas e vagas são simuladas. Compre a viagem em <b>Viagens</b> e chegue com descanso: estar cansado, com sono ou machucado derruba sua nota.</Tip>
          {c.peneiras.length === 0 ? <Empty>Sem peneiras por enquanto. Volte na segunda-feira.</Empty> : (
            <div className="stack" style={{ gap: 10 }}>
              {c.peneiras.map((p) => {
                const club = clubById(p.clubId);
                const o = peneiraOdds(g, p);
                const city = cityById(club.cityId);
                return (
                  <div key={p.id} className="cr-offer">
                    <Crest clubId={p.clubId} size={42} />
                    <div className="grow">
                      <div className="bold">{club.name} <span className="chip tiny">{TIER_NAME[tierOf(g, p.clubId)]}</span></div>
                      <div className="tiny muted">{p.kind === 'base' ? 'Peneira da base' : 'Peneira de profissionais'} • {fmtDate(p.date)} às {fmtTime(p.date)} • {city.name}-{city.state}</div>
                      <div className="tiny">Nível exigido ~{Math.round(o.req)} • sua nota de teste ~{Math.round(o.score)} • chances <b className={o.pct >= 65 ? 'good' : o.pct >= 35 ? 'gold' : 'bad'}>{o.label} ({o.pct}%)</b>{p.ref ? ` • indicação de ${p.ref}` : ''}</div>
                      <div className="tiny muted">{p.cost ? `Taxa ${brl(p.cost)}` : 'Sem taxa'}</div>
                    </div>
                    <div className="stack" style={{ gap: 6 }}>
                      {p.signed ? (
                        <>
                          <span className="chip on tiny">Inscrito ✓</span>
                          <button className="btn sm" onClick={() => nav.go('viagens')}>Ir a Viagens</button>
                          <button className="btn sm" onClick={() => run((s) => cancelPeneira(s, p.id))}>Cancelar</button>
                        </>
                      ) : <button className="btn primary sm" onClick={() => run((s) => signUpPeneira(s, p.id))}>Inscrever</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}
      <Card title="Empresário" icon={<span>🤝</span>}>
        {ag ? (
          <div className="row wrap" style={{ alignItems: 'center', gap: 10 }}>
            <div className="grow"><div className="bold">{ag.name}</div><div className="tiny muted">{ag.desc} Comissão {Math.round(ag.fee * 100)}% do salário.</div></div>
            <button className="btn" onClick={() => run((s) => fireAgent(s))}>Dispensar</button>
          </div>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {AGENTS.map((a) => (
              <div key={a.id} className="row cr-line" style={{ alignItems: 'center', gap: 10 }}>
                <div className="grow"><div className="bold small">{a.name}</div><div className="tiny muted">{a.desc} Comissão {Math.round(a.fee * 100)}%.</div></div>
                <button className="btn sm" onClick={() => run((s) => hireAgent(s, a.id))}>Contratar</button>
              </div>
            ))}
          </div>
        )}
        <Tip className="tiny dim">Cuidado com "empresários" que cobram taxa adiantada: nem todo mundo é de confiança.</Tip>
      </Card>
    </div>
  );
}

function OfferCard({ o, g, run }: { o: CareerOffer; g: GameState; run: (fn: (s: GameState) => { ok: boolean; msg: string }) => boolean }) {
  const club = clubById(o.clubId);
  const waiting = o.note.startsWith('Resposta em') && g.now < o.expires - 20 * DAY;
  const c = careerView(g);
  const net = salaryNet(o.salary, agentOf(c)?.fee ?? 0);
  const [ask, setAsk] = useState(false);
  const label = { peneira: 'Peneira', proposta: 'Proposta de mercado', renovacao: 'Renovação', promocao: 'Promoção ao profissional', emprestimo: 'Empréstimo', indicacao: 'Indicação' }[o.source];
  return (
    <div className="cr-offer">
      <Crest clubId={o.clubId} size={44} />
      <div className="grow">
        <div className="bold">{club.name} <span className="chip tiny">{label}</span></div>
        <div className="tiny muted">{o.kind === 'base' ? 'Contrato de base' : o.kind === 'emprestimo' ? 'Empréstimo' : 'Contrato profissional'} • {o.years} ano(s) • {TIER_NAME[tierOf(g, o.clubId)]} • {cityById(club.cityId).name}</div>
        <div className="small"><b>{brl(o.salary)}</b>/mês <span className="tiny muted">(líquido ~{brl(net.net)})</span>{o.winBonus ? ` • bicho ${brl(o.winBonus)}/vitória` : ''}{o.luvas ? ` • luvas ${brl(o.luvas)}` : ''}</div>
        <div className="tiny muted">Multa {brl(o.fine)} • válida até {fmtDate(o.expires)}{o.fee ? ` • passe ~R$ ${o.fee.toLocaleString('pt-BR')} mi` : ''}</div>
        {waiting && <div className="tiny gold">⏳ {o.note}</div>}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <button className="btn primary sm" disabled={waiting} onClick={() => (g.job || (c.contract && o.source !== 'renovacao' && o.source !== 'promocao') ? setAsk(true) : run((s) => acceptOffer(s, o.id)))}>Aceitar</button>
        {!waiting && !o.countered && o.kind !== 'base' && <button className="btn sm" onClick={() => run((s) => counterOffer(s, o.id))}>Negociar</button>}
        <button className="btn sm" onClick={() => run((s) => declineOffer(s, o.id))}>Recusar</button>
      </div>
      {ask && (
        <Modal title={`Assinar com o ${club.name}?`} onClose={() => setAsk(false)}>
          <ul className="small cr-list">
            {g.job && <li>Você vai <b>pedir demissão</b> de {g.job.title} ({g.job.company}).</li>}
            {club.cityId !== g.character.homeCityId && <li>Você vai <b>se mudar para {cityById(club.cityId).name}</b>. Parceiro(a) e amigos ficam longe (afinidade cai um pouco).</li>}
            {c.contract && o.source !== 'renovacao' && o.source !== 'promocao' && <li>Seu clube atual precisa liberar. Se ele não aceitar, a negociação cai.</li>}
            {clubById(g.character.clubId).rivals.includes(o.clubId) && <li>⚠️ É <b>rival do seu time do coração</b>: a torcida pode não perdoar.</li>}
            {o.clubId === g.character.clubId && <li>❤️ É o <b>seu time do coração</b>!</li>}
            <li>Treinos e jogos entram na sua agenda. Faltar custa confiança e multa.</li>
          </ul>
          <div className="row"><button className="btn primary" onClick={() => { run((s) => acceptOffer(s, o.id)); setAsk(false); }}>Assinar</button><button className="btn" onClick={() => setAsk(false)}>Voltar</button></div>
        </Modal>
      )}
    </div>
  );
}

// ---------- Contrato ----------

function ContractTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = careerView(g);
  const [ask, setAsk] = useState(false);
  const k = c.contract;
  if (c.stage === 'aposentado') return <Retired />;
  if (!k) {
    return (
      <div className="stack">
        <Card title="Sem contrato" icon={<span>📄</span>}><Empty>{c.stage === 'livre' ? 'Você é agente livre: veja as propostas em Clubes.' : 'Passe numa peneira para assinar o primeiro contrato.'}</Empty></Card>
        <ClubHistory c={c} />
      </div>
    );
  }
  const club = clubById(k.clubId);
  const role = roleOf(g);
  const rival = rivalInPosition(g);
  const net = salaryNet(k.salary, agentOf(c)?.fee ?? 0);
  const left = Math.max(0, Math.round((k.to - g.now) / DAY));
  const fineNow = Math.round(Math.min(k.fine * 0.25 * (left * DAY / Math.max(1, k.to - k.from)), (left / 30) * k.salary * 0.4) / 100) * 100;
  return (
    <div className="stack">
      <Card title={club.name} icon={<Crest clubId={k.clubId} size={34} />} aside={<span className="chip">{k.kind === 'base' ? 'Base' : k.kind === 'emprestimo' ? 'Empréstimo' : TIER_NAME[tierOf(g, k.clubId)]}</span>}>
        <div className="grid g2">
          <Stat label="Salário bruto" value={brl(k.salary)} sub={`líquido ~${brl(net.net)}`} tone="gold" />
          <Stat label="Termina em" value={fmtDate(k.to)} sub={`${left} dias`} />
          <Stat label="Multa rescisória" value={brl(k.fine)} />
          <Stat label="Bicho por vitória" value={brl(k.winBonus)} />
          <Stat label="Bônus por gol" value={brl(k.goalBonus)} />
          <Stat label="Papel no elenco" value={ROLE_NAME[role]} sub={`confiança ${Math.round(c.trust)}`} />
        </div>
        {k.parent && <p className="tiny muted">Emprestado pelo {clubById(k.parent.clubId).name} (contrato original até {fmtDate(k.parent.to)}).</p>}
        {rival && <p className="small muted">Concorrente direto: <b>{rival.name}</b> ({rival.overall}, {rival.age} anos). Sua nota: <b>{overallOf(c.attrs, c.pos)}</b>.</p>}
        {c.owed > 0 && <Notice tone="bad">Salário atrasado: {brl(c.owed)}.</Notice>}
        {c.missed > 0 && <Notice tone="warn">{c.missed} falta(s) injustificada(s) neste mês. A terceira gera multa; a sétima, demissão.</Notice>}
        <div className="row wrap mt" style={{ gap: 8 }}>
          {k.kind !== 'base' && <button className="btn" disabled={!!c.listed} onClick={() => run((s) => requestTransfer(s))}>{c.listed ? 'Na lista de transferência' : 'Pedir para sair'}</button>}
          <button className="btn danger" onClick={() => setAsk(true)}>Rescindir contrato</button>
        </div>
      </Card>
      <ClubHistory c={c} />
      {ask && (
        <Modal title="Rescindir contrato?" onClose={() => setAsk(false)}>
          <p className="small">Você paga {fineNow ? brl(fineNow) : 'nada'} de multa e fica sem clube. Treinos e jogos saem da agenda.</p>
          <div className="row"><button className="btn danger" onClick={() => { run((s) => terminateContract(s)); setAsk(false); }}>Rescindir</button><button className="btn" onClick={() => setAsk(false)}>Voltar</button></div>
        </Modal>
      )}
    </div>
  );
}

function ClubHistory({ c }: { c: CareerState }) {
  if (!c.history.length) return null;
  return (
    <Card title="Clubes por onde passou" icon={<span>🧳</span>}>
      <div className="stack" style={{ gap: 6 }}>
        {c.history.map((h, i) => (
          <div key={i} className="row cr-line" style={{ alignItems: 'center', gap: 8 }}>
            <Crest clubId={h.clubId} size={26} />
            <span className="grow small">{clubById(h.clubId).name} <span className="tiny muted">({h.kind === 'base' ? 'base' : h.kind === 'emprestimo' ? 'empréstimo' : 'profissional'})</span></span>
            <span className="tiny muted">{fmtDate(h.from)} – {fmtDate(h.to)} • {h.reason}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ---------- Jogos ----------

const ROLE_TXT: Record<MatchRow['role'], string> = { titular: 'Titular', banco: 'Do banco', 'nao-jogou': 'Não jogou', dm: 'Departamento médico', suspenso: 'Suspenso', fora: 'Fora' };

function Games() {
  const g = useGame((s) => s.game)!;
  const c = careerView(g);
  const k = c.contract;
  const upcoming = k && k.kind !== 'base'
    ? g.league.fixtures.filter((f) => !f.played && (f.home === k.clubId || f.away === k.clubId) && f.kickoff >= g.now).sort((a, b) => a.kickoff - b.kickoff).slice(0, 4) : [];
  const rows = c.matches.filter((m) => m.kind !== 'varzea').slice(0, 20);
  const varzea = c.matches.filter((m) => m.kind === 'varzea').slice(0, 5);
  const seasons = [...c.stats].sort((a, b) => b.season - a.season);
  return (
    <div className="stack">
      {upcoming.length > 0 && (
        <Card title="Próximos jogos" icon={<span>🗓️</span>}>
          {upcoming.map((f) => (
            <div key={f.id} className="row cr-line" style={{ alignItems: 'center', gap: 8 }}>
              <Crest clubId={f.home} size={24} /> <span className="small">{clubById(f.home).short} x {clubById(f.away).short}</span> <Crest clubId={f.away} size={24} />
              <span className="grow" /><span className="tiny muted">{fmtDateTime(f.kickoff)}</span>
            </div>
          ))}
          <Tip className="tiny dim">Concentração entra na agenda automaticamente. Em jogos fora, o clube viaja com você.</Tip>
        </Card>
      )}
      <Card title="Últimos jogos" icon={<span>⚽</span>}>
        {rows.length === 0 ? <Empty>Nenhum jogo oficial ainda.</Empty> : (
          <div className="stack" style={{ gap: 4 }}>
            {rows.map((m, i) => (
              <div key={i} className="cr-game">
                <span className="tiny muted">{fmtShortDate(m.t)}</span>
                <span className="grow small">{clubById(m.clubId).short} {m.hg} x {m.ag} {clubById(m.opp).short} <span className="tiny muted">• {m.comp}{m.kind === 'base' ? ' (base)' : ''}</span></span>
                <span className="tiny">{ROLE_TXT[m.role]}{m.min ? ` ${m.min}'` : ''}</span>
                {m.min > 0 && <b className={`cr-rate ${ratingTone(m.rating)}`}>{m.rating.toFixed(1)}</b>}
                {(m.goals > 0 || m.assists > 0) && <span className="tiny">{m.goals ? `⚽${m.goals}` : ''}{m.assists ? ` 🅰️${m.assists}` : ''}</span>}
                {m.yellow > 0 && <span>🟨</span>}{m.red > 0 && <span>🟥</span>}
              </div>
            ))}
          </div>
        )}
      </Card>
      {seasons.length > 0 && (
        <Card title="Estatísticas por temporada" icon={<span>📈</span>}>
          <div className="cr-table">
            <div className="cr-tr head"><span>Ano</span><span>Clube</span><span>J</span><span>Gols</span><span>Ass.</span><span>Nota</span></div>
            {seasons.map((l, i) => (
              <div key={i} className="cr-tr"><span>{l.season}</span><span>{clubById(l.clubId).short}</span><span>{l.apps}</span><span>{l.goals}</span><span>{l.assists}</span><span>{l.rated ? (l.ratingSum / l.rated).toFixed(2) : '–'}</span></div>
            ))}
          </div>
        </Card>
      )}
      {varzea.length > 0 && (
        <Card title="Várzea recente" icon={<span>🥅</span>}>
          {varzea.map((m, i) => <div key={i} className="row cr-line"><span className="grow small">{m.note} • {m.hg} x {m.ag}</span><b className={`cr-rate ${ratingTone(m.rating)}`}>{m.rating.toFixed(1)}</b></div>)}
        </Card>
      )}
    </div>
  );
}

// ---------- História ----------

function Retired() {
  const g = useGame((s) => s.game)!;
  const c = careerView(g);
  const t = totals(c);
  return (
    <div className="stack">
      <section className="cr-hero"><div className="cr-ball">🧤</div><div className="grow"><div className="upper tiny banner-kicker">Aposentado</div><h2 className="page-title">Carreira encerrada</h2><div className="small muted">{c.retired ? `${fmtDate(c.retired.t)} • ${c.retired.reason}` : ''}</div></div></section>
      <div className="grid g4"><Stat label="Jogos" value={t.apps} /><Stat label="Gols" value={t.goals} tone="gold" /><Stat label="Assistências" value={t.assists} /><Stat label="Títulos" value={c.trophies.length} tone="gold" /></div>
      <History />
    </div>
  );
}

function History() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = careerView(g);
  const t = totals(c);
  const [ask, setAsk] = useState(false);
  const age = ageOf(g);
  const sel = c.caps.sub20 + c.caps.principal;
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat label="Jogos" value={t.apps} sub={`${t.starts} como titular`} />
        <Stat label="Gols" value={t.goals} tone="gold" sub={t.apps ? `${(t.goals / t.apps).toFixed(2)} por jogo` : undefined} />
        <Stat label="Assistências" value={t.assists} />
        <Stat label="Nota média" value={t.rated ? (t.ratingSum / t.rated).toFixed(2) : '–'} />
        <Stat label="Títulos" value={c.trophies.length} tone="gold" />
        <Stat label="Seleção" value={sel} sub={`${c.caps.principal} principal • ${c.caps.sub20} sub-20`} />
        <Stat label="Ganhos na carreira" value={brl(c.earned)} />
        <Stat label="Lesões" value={c.injuries} />
      </div>
      <Card title="Troféus" icon={<Trophy size={20} />}>
        {c.trophies.length === 0 ? <Empty>Ainda sem títulos. Eles aparecem quando seu clube é campeão com você no elenco.</Empty> : (
          <div className="grid auto-sm">
            {c.trophies.map((x, i) => (
              <div key={i} className="tile"><div style={{ fontSize: 26 }}>🏆</div><div className="bold small">{x.name}</div><div className="tiny muted">{clubById(x.clubId).name} • {fmtDate(x.t)}</div></div>
            ))}
          </div>
        )}
      </Card>
      <Card title="Diário da carreira" icon={<span>📖</span>}>
        {c.log.length === 0 ? <Empty>Nada ainda.</Empty> : c.log.slice(0, 25).map((l, i) => (
          <div key={i} className="row cr-line"><span>{l.emoji}</span><span className="grow small">{l.text}</span><span className="tiny muted">{fmtDate(l.t)}</span></div>
        ))}
      </Card>
      {c.stage !== 'aposentado' && c.stage !== 'nenhum' && (
        <Card title="Pendurar as chuteiras" icon={<span>🧤</span>}>
          <p className="small muted" style={{ marginTop: 0 }}>{age >= 33 ? 'Aos ' + age + ' anos, muita gente encerra a carreira. ' : ''}Aposentar-se rescinde o contrato, tira os treinos da agenda e grava sua história nas Memórias. Não tem volta.</p>
          <button className="btn danger" onClick={() => setAsk(true)}>Me aposentar</button>
        </Card>
      )}
      {ask && (
        <Modal title="Encerrar a carreira?" onClose={() => setAsk(false)}>
          <p className="small">Você encerra a carreira de jogador definitivamente. Seus números ficam salvos.</p>
          <div className="row"><button className="btn danger" onClick={() => { run((s) => retire(s)); setAsk(false); }}>Aposentar</button><button className="btn" onClick={() => setAsk(false)}>Voltar</button></div>
        </Modal>
      )}
    </div>
  );
}


// Perfil › Lenda: o final do jogo. Cena final, Salão da Fama, final eterna do Mundial,
// hino com seu nome, estátua, Modo Lenda e herança (Jogo Novo+).
import { useEffect, useRef, useState } from 'react';
import { Tip } from '../tips';
import { Crown } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { Bar, Card, Crest, Modal } from '../components/ui';
import { clubById } from '../../data/clubs';
import {
  FINAL_BEATS, SECRET_GOALS, STATUE_POSES, buildStatue, claimSecret, enterLegendMode, ensureLenda, finalCandidates, finishFinal, fullName, hasGold,
  lendaAnthem, lendaCredits, lendaProgress, plusBonus, readHall, saveToHall, secretValue, seeScene, singAnthem,
} from '../../engine/lenda';
import { brl } from '../../engine/util';
import { LegadoCard } from './Legado';
import './lenda.css';

/** Troféu e camisa dourados (Estante e Vitrine). */
export function LendaGold({ compact }: { compact?: boolean }) {
  const g = useGame((s) => s.game)!;
  if (!hasGold(g)) return null;
  const club = clubById(g.character.clubId);
  return (
    <div className={`lenda-gold ${compact ? 'compact' : ''}`}>
      <svg viewBox="0 0 80 90" width={compact ? 56 : 72} aria-label="Troféu Lenda do Torcedor" role="img">
        <defs><linearGradient id="lg" x1="0" x2="1"><stop offset="0" stopColor="#fff2a8" /><stop offset=".5" stopColor="#f5c518" /><stop offset="1" stopColor="#b8860b" /></linearGradient></defs>
        <path d="M22 8h36v22c0 14-8 22-18 22S22 44 22 30z" fill="url(#lg)" />
        <path d="M22 14H8c0 14 6 22 16 24M58 14h14c0 14-6 22-16 24" fill="none" stroke="#d4a017" strokeWidth="4" />
        <rect x="35" y="50" width="10" height="16" fill="url(#lg)" /><rect x="24" y="66" width="32" height="10" rx="2" fill="url(#lg)" />
        <text x="40" y="35" textAnchor="middle" fontSize="18">⭐</text>
      </svg>
      <svg viewBox="0 0 80 90" width={compact ? 56 : 72} aria-label="Camisa dourada" role="img">
        <path d="M24 10l-16 12 8 12 8-5v47h32V29l8 5 8-12-16-12c-3 6-8 9-16 9s-13-3-16-9z" fill="url(#lg)" stroke="#8a6508" strokeWidth="2" />
        <text x="40" y="52" textAnchor="middle" fontSize="11" fontWeight="800" fill="#6b4c05">{g.character.lastName.slice(0, 8).toUpperCase()}</text>
        <text x="40" y="70" textAnchor="middle" fontSize="20" fontWeight="800" fill="#6b4c05">10</text>
      </svg>
      <div className="small"><b>Lenda do Torcedor</b><div className="tiny muted">{club.name} • troféu e camisa dourada</div></div>
    </div>
  );
}

function Credits({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const lines = lendaCredits(g);
  const [n, setN] = useState(0);
  const ref = useRef(false);
  useEffect(() => {
    const t = window.setInterval(() => setN((x) => Math.min(lines.length, x + 1)), 700);
    return () => window.clearInterval(t);
  }, [lines.length]);
  const end = n >= lines.length;
  return (
    <Modal title="🏆 Lenda do Torcedor" onClose={onClose}>
      <div className="lenda-credits" aria-live="polite">
        <h2 className="lenda-name">{fullName(g)}</h2>
        {lines.slice(0, n).map((l) => (
          <div key={l.title} className="lenda-credit"><span aria-hidden>{l.emoji}</span><div><div className="tiny muted">{l.title}</div><b>{l.text}</b></div></div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        {!end && <button className="btn" onClick={() => setN(lines.length)}>Pular</button>}
        {end && <button className="btn primary" onClick={() => { if (!ref.current) { ref.current = true; run((s) => seeScene(s)); } onClose(); }}>Entrar para o Salão da Fama 🏆</button>}
      </div>
    </Modal>
  );
}

function FinalWizard({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const cands = finalCandidates(g);
  const [sel, setSel] = useState<string[]>(() => cands.slice(0, 4).map((p) => p.id));
  const [step, setStep] = useState(-1);
  const [picks, setPicks] = useState<number[]>([]);
  const beat = FINAL_BEATS[step];
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const done = step >= FINAL_BEATS.length;
  return (
    <Modal title="🌍 Final do Mundial" onClose={onClose}>
      {step < 0 && (
        <div className="stack">
          <p className="small" style={{ margin: 0 }}>O sonho: seu {clubById(g.character.clubId).name} na final do Mundial, e você na arquibancada com quem importa. Quem vai com você?</p>
          <div className="lenda-pick">{cands.map((p) => <button key={p.id} className={`chip ${sel.includes(p.id) ? 'on' : ''}`} onClick={() => toggle(p.id)}>{p.emoji} {p.nickname || p.name.split(' ')[0]}</button>)}</div>
          <button className="btn primary" onClick={() => setStep(0)}>Entrar no estádio</button>
        </div>
      )}
      {beat && (
        <div className="stack">
          <div className="lenda-beat"><span aria-hidden>{beat.emoji}</span><div><b>{beat.title}</b><div className="small muted">{beat.text}</div></div></div>
          {beat.options.map((o, i) => (
            <button key={o.label} className="btn" onClick={() => { const np = [...picks, i]; setPicks(np); if (step === FINAL_BEATS.length - 1) run((s) => finishFinal(s, sel, np)); setStep(step + 1); }}>{o.label}</button>
          ))}
          <Bar value={step + 1} max={FINAL_BEATS.length} tone="gold" thin />
        </div>
      )}
      {done && g.lenda?.final && (
        <div className="stack">
          <h3 style={{ margin: 0 }}>🏆 Campeão do mundo para sempre</h3>
          <p className="small" style={{ margin: 0 }}>Final {g.lenda.final.rating.toLowerCase()}.</p>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{g.lenda.final.beats.map((b) => <li key={b}>{b}</li>)}</ul>
          <button className="btn primary" onClick={onClose}>Fechar</button>
        </div>
      )}
    </Modal>
  );
}

function Anthem({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const lines = lendaAnthem(g);
  const [i, setI] = useState(-1);
  useEffect(() => {
    if (i < 0 || i >= lines.length) return;
    const t = window.setTimeout(() => setI(i + 1), 1500);
    return () => window.clearTimeout(t);
  }, [i, lines.length]);
  const start = () => { setI(0); run((s) => singAnthem(s)); };
  return (
    <Modal title="🎶 A torcida canta sua história" onClose={onClose}>
      <div className="lenda-anthem">{lines.map((l, k) => <p key={k} className={k === i ? 'now' : k < i ? 'past' : ''}>{l}</p>)}</div>
      {i < 0 && <button className="btn primary" onClick={start}>Cantar junto</button>}
      {i >= lines.length && <p className="small gold">A arquibancada inteira cantou. Agora o canto "Hino do clube" cita o seu nome nos jogos.</p>}
    </Modal>
  );
}

export function LendaScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const l = ensureLenda(g);
  const prog = lendaProgress(g);
  const [credits, setCredits] = useState(false);
  const [final, setFinal] = useState(false);
  const [hymn, setHymn] = useState(false);
  const hall = readHall();
  const club = clubById(g.character.clubId);
  const legend = l.doneAt !== undefined;
  useEffect(() => { if (legend) saveToHall(g); }, [legend]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="stack">
      <Card title="Lenda do Torcedor" icon={<Crown size={20} />} aside={legend ? '🏆 Lenda' : `${prog.done}/${prog.total} metas`}>
        {!legend && (
          <>
            <Tip className="small muted" style={{ marginTop: 0 }}>Cumpra todas as metas (Perfil › Metas) para ver o final do jogo: Salão da Fama, final do Mundial na arquibancada, hino com seu nome, estátua e Jogo Novo+.</Tip>
            <Bar value={prog.done} max={prog.total} tone="gold" />
            <div className="tiny muted">{prog.total - prog.done} meta(s) restante(s).</div>
          </>
        )}
        {legend && (
          <div className="stack" style={{ gap: 8 }}>
            <LendaGold />
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn primary" onClick={() => setCredits(true)}>{l.sceneSeen ? '🎬 Rever a cena final' : '🎬 Ver a cena final'}</button>
              <button className="btn" onClick={() => setFinal(true)} disabled={!!l.final}>{l.final ? `🌍 Final ${l.final.rating.toLowerCase()} vivida` : '🌍 Final do Mundial'}</button>
              <button className="btn" onClick={() => setHymn(true)}>🎶 Hino da sua história</button>
            </div>
            {l.final && <p className="small" style={{ margin: 0 }}>Você foi campeão do mundo com {l.final.companions.join(', ') || 'o coração cheio'}.</p>}
          </div>
        )}
      </Card>
      {legend && (
        <Card title="Estátua no museu do clube" icon={<span aria-hidden>🗿</span>}>
          {l.statue ? <p className="small" style={{ marginTop: 0 }}>{STATUE_POSES.find((p) => p.id === l.statue!.pose)?.emoji} {l.statue.plaque} Veja em Perfil › Museu.</p> : <p className="small muted" style={{ marginTop: 0 }}>O {club.name} quer eternizar você no museu. Escolha a pose.</p>}
          <div className="row wrap" style={{ gap: 6 }}>{STATUE_POSES.map((p) => <button key={p.id} className={`chip ${l.statue?.pose === p.id ? 'on' : ''}`} onClick={() => run((s) => buildStatue(s, p.id))}>{p.emoji} {p.label}</button>)}</div>
        </Card>
      )}
      {(legend || l.plus) && (
        <Card title="Modo Lenda" icon={<span aria-hidden>🕶️</span>} aside={l.legendMode ? `${Object.keys(l.secret).length}/${SECRET_GOALS.length}` : undefined}>
          {!l.legendMode ? (
            <>
              <Tip className="small muted" style={{ marginTop: 0 }}>Metas secretas para quem já zerou o jogo: só aparecem as pistas.</Tip>
              <button className="btn primary" onClick={() => run((s) => enterLegendMode(s))}>Ativar Modo Lenda</button>
            </>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {SECRET_GOALS.map((d) => {
                const done = l.secret[d.id] !== undefined;
                const v = secretValue(g, d);
                return (
                  <div key={d.id} className={`goal ${done ? 'done' : ''}`}>
                    <div className="goal-ico" aria-hidden>{done ? d.emoji : '❓'}</div>
                    <div className="goal-body">
                      <div className="row between"><b className="small">{done ? d.name : '???'}</b><span className="tiny gold">🎁 {brl(d.money)}</span></div>
                      <div className="tiny muted">{done ? d.desc : d.hint}</div>
                      {done ? (l.secretClaimed[d.id] !== undefined ? <span className="goal-ok">✓ resgatada</span> : <button className="btn sm primary" onClick={() => run((s) => claimSecret(s, d.id))}>Resgatar</button>) : <Bar value={v} max={d.target} tone="gold" thin />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}
      <LegadoCard />
      <Card title="Salão da Fama dos Torcedores Lendários" icon={<span aria-hidden>🏛️</span>}>
        {hall.length === 0 ? <p className="small muted" style={{ margin: 0 }}>Vazio por enquanto. Quem zera o jogo entra aqui, e o legado vale em qualquer jogo novo.</p> : (
          <div className="stack" style={{ gap: 8 }}>
            {[...hall].reverse().map((h, i) => (
              <div key={i} className="lenda-hall">
                <Crest clubId={h.clubId} size={32} />
                <div><b className="small">{h.name}{h.gen > 1 ? ` (geração ${h.gen})` : ''}</b><div className="tiny muted">{clubById(h.clubId).name} • {h.titles} títulos • {h.games} jogos • {h.stadiums} estádios • {h.trips} viagens{h.final ? ` • Final ${h.rating?.toLowerCase()}` : ''}</div><div className="tiny dim">{h.when} • herança de {brl(plusBonus(h).money)} no Jogo Novo+</div></div>
              </div>
            ))}
          </div>
        )}
        <Tip className="tiny muted" style={{ marginBottom: 0 }}>Jogo Novo+: ao criar um torcedor novo, escolha “Herdeiro de…” no primeiro passo.</Tip>
      </Card>
      {credits && <Credits onClose={() => setCredits(false)} />}
      {final && <FinalWizard onClose={() => setFinal(false)} />}
      {hymn && <Anthem onClose={() => setHymn(false)} />}
    </div>
  );
}

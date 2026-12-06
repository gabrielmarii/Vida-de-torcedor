import { useState } from 'react';
import { Award, Download, Heart, Home, Settings, Trash2, Upload } from 'lucide-react';
import { useGame, exportSave, importSave, saveNow } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { CITIES, STATES, cityById } from '../../data/cities';
import { EDU_NAMES } from '../../data/jobs';
import { ACHIEVEMENTS, FAN_LEVELS, fanLevel } from '../../data/progression';
import { HOUSING, housingById } from '../../data/lifestyle';
import { PERSONALITIES } from '../../engine/newGame';
import { ageAt, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { LEISURE, MOVE_CITY_COST, conflictsWithWork, leisure, moveCity, moveHouse, sleep } from '../../engine/actions';
import { Memories } from './Memories';
import { FoodScreen } from './FoodScreen';
import { HealthScreen } from './HealthScreen';
import { useNav } from '../nav';
import { Bar, Card, Crest, Meter, Modal, Stat, Tabs } from '../components/ui';

/** Atividades que ganharam versão completa em Perfil › Saúde. */
const HEALTH_MOVED = new Set(['academia', 'corrida', 'medico', 'terapia']);

type Sub = 'perfil' | 'memorias' | 'vida' | 'saude' | 'comida' | 'conquistas' | 'config';

export function ProfileScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'perfil');
  return (
    <div className="stack">
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'perfil', label: 'Perfil' }, { id: 'memorias', label: 'Memórias' }, { id: 'vida', label: 'Vida pessoal' }, { id: 'saude', label: 'Saúde' }, { id: 'comida', label: 'Alimentação' }, { id: 'conquistas', label: 'Conquistas' }, { id: 'config', label: 'Jogo' }]} />
      {sub === 'perfil' && <Profile />}
      {sub === 'memorias' && <Memories />}
      {sub === 'vida' && <Life onFood={() => setSub('comida')} onHealth={() => setSub('saude')} />}
      {sub === 'saude' && <HealthScreen />}
      {sub === 'comida' && <FoodScreen />}
      {sub === 'conquistas' && <Achievements />}
      {sub === 'config' && <Config />}
    </div>
  );
}

function Profile() {
  const g = useGame((s) => s.game)!;
  const c = g.character;
  const lvl = fanLevel(g.fan.xp);
  const SK = ['#f2d3b1', '#e0b48c', '#c68b5f', '#9c6440', '#6e4428', '#47301c'];
  return (
    <div className="stack">
      <section className="profile-hero">
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <div className="avatar lg" style={{ background: SK[c.avatar.skin] }}>{c.avatar.emoji}</div>
          <div className="grow">
            <div className="upper tiny banner-kicker">Torcedor</div>
            <h2 className="page-title">{c.firstName} {c.lastName}</h2>
            <div className="small banner-meta">{ageAt(c.birth, g.now)} anos • nasceu em {fmtDate(c.birth)}</div>
          </div>
          <div className="profile-crest"><Crest clubId={c.clubId} size={50} /></div>
        </div>
        <div className="profile-facts">
          <span className="chip">📍 {cityById(c.homeCityId).name} – {cityById(c.homeCityId).state}, {c.country}</span>
          <span className="chip">🧠 {PERSONALITIES[c.personality].label}</span>
          <span className="chip">🎓 {EDU_NAMES[g.education.level]}</span>
          <span className="chip">🏠 {housingById(g.housingId).name}</span>
          <span className="chip">💼 {g.job ? g.job.title : 'Desempregado'}</span>
        </div>
      </section>
      <Card title="Indicadores" icon={<Heart size={20} />}>
        <div className="grid g2 collapse">
          <Meter label="Saúde" value={g.needs.health} />
          <Meter label="Energia" value={g.needs.energy} />
          <Meter label="Sono / descanso" value={g.needs.sleep} />
          <Meter label="Alimentação" value={g.needs.satiety} />
          <Meter label="Felicidade" value={g.needs.happiness} />
          <Meter label="Estresse" value={g.needs.stress} tone="inverse" />
          <Meter label="Paixão pelo time" value={g.fan.passion} tone="gold" />
          <Meter label="Reputação" value={g.fan.reputation} tone="gold" />
        </div>
      </Card>
      <Card title={`Nível ${lvl.level}: ${lvl.name}`} icon={<Award size={20} />} aside={`${g.fan.xp} XP`}>
        <Bar value={lvl.progress * 100} tone="gold" />
        <div className="tiny muted mt">{lvl.next ? `Próximo: ${lvl.next.name} (${lvl.next.xp} XP)` : 'Nível máximo!'}</div>
        <div className="row wrap mt" style={{ gap: 6 }}>{FAN_LEVELS.map((l) => <span key={l.level} className={`chip tiny ${g.fan.xp >= l.xp ? 'on' : ''}`}>{l.level}. {l.name}</span>)}</div>
        <div className="grid g4 mt">
          <Stat label="Dinheiro" value={brl(g.finance.balance)} tone="gold" />
          <Stat label="Jogos no estádio" value={g.fan.gamesAttended} sub={`${g.fan.awayGames} fora de casa`} />
          <Stat label="Jogos pela TV" value={g.fan.gamesTV} />
          <Stat label="Viagens" value={g.fan.trips} sub={`${g.fan.caravans} caravanas`} />
          <Stat label="Estádios" value={g.fan.stadiums.length} />
          <Stat label="Clássicos" value={g.fan.classicsAttended} />
          <Stat label="Finais" value={g.fan.finalsAttended} />
          <Stat label="Amizades" value={g.people.filter((p) => p.role === 'amigo').length} />
        </div>
        {g.fan.stadiums.length > 0 && <p className="tiny muted">Estádios visitados: {g.fan.stadiums.join(', ')}</p>}
      </Card>
    </div>
  );
}

function Life({ onFood, onHealth }: { onFood: () => void; onHealth: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [confirm, setConfirm] = useState<{ label: string; minutes: number; fn: () => void } | null>(null);
  const guard = (label: string, minutes: number, fn: () => void) => {
    if (conflictsWithWork(g, minutes)) setConfirm({ label, minutes, fn });
    else fn();
  };
  return (
    <div className="stack">
      <Card title="Saúde e rotina" icon={<span>🩺</span>} aside={<button className="btn sm primary" onClick={onHealth}>Abrir</button>}>
        <p className="small muted">Academia, treinos, sono, doenças e lesões, médico/SUS/plano, farmácia e hábitos ficam na aba Saúde.</p>
      </Card>
      <Card title="Alimentação" icon={<span>🍽️</span>} aside={<button className="btn sm primary" onClick={onFood}>Abrir</button>}>
        <p className="small muted">Cozinhar, geladeira, mercados, restaurantes e a rotina de refeições ficam na aba Alimentação.</p>
      </Card>
      <Card title="Sono" icon={<span>😴</span>}>
        <div className="row wrap">
          <button className="btn" onClick={() => guard('Dormir até 7h', 600, () => run((s) => sleep(s)))}>Dormir até as 7h</button>
          <button className="btn" onClick={() => guard('Cochilo', 60, () => run((s) => sleep(s, 1)))}>Cochilo de 1h</button>
        </div>
        <p className="tiny dim">À noite o personagem dorme sozinho (23h–7h) se estiver livre. Viagens noturnas e falta de hospedagem prejudicam o sono.</p>
      </Card>
      <Card title="Saúde, lazer e bem-estar" icon={<span>🌿</span>}>
        <div className="grid auto-sm">
          {LEISURE.filter((l) => !HEALTH_MOVED.has(l.id)).map((l) => (
            <button key={l.id} className="option-card" onClick={() => guard(l.name, l.minutes, () => run((s) => leisure(s, l.id)))}>
              <div className="bold small">{l.emoji} {l.name}</div>
              <div className="tiny muted">{l.cost ? brl(l.cost) : 'Grátis'} • {l.minutes >= 60 ? `${l.minutes / 60}h` : `${l.minutes} min`}</div>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Moradia" icon={<Home size={20} />} aside={housingById(g.housingId).name}>
        <div className="list">
          {HOUSING.map((h) => (
            <div key={h.id} className="list-item">
              <div className="grow"><div className="small bold">{h.name}</div><div className="tiny muted">{h.rent ? `${brl(h.rent)}/mês` : 'sem aluguel'} • conforto {h.rest}/8 • felicidade {h.happiness > 0 ? '+' : ''}{h.happiness}</div></div>
              {g.housingId === h.id ? <span className="chip good">atual</span> : <button className="btn sm" onClick={() => guard('Mudança', 360, () => run((s) => moveHouse(s, h.id)))}>Mudar{h.rent ? ` (${brl(h.rent + 800)})` : ''}</button>}
            </div>
          ))}
        </div>
      </Card>
      <HomeCity guard={guard} />
      {confirm && (
        <Modal title="Conflito com o trabalho" onClose={() => setConfirm(null)}>
          <p>"{confirm.label}" ocupa o horário do seu expediente. Isso conta como falta. Continuar?</p>
          <div className="row"><button className="btn danger" onClick={() => { confirm.fn(); setConfirm(null); }}>Sim, faltar</button><button className="btn" onClick={() => setConfirm(null)}>Cancelar</button></div>
        </Modal>
      )}
    </div>
  );
}

function Achievements() {
  const g = useGame((s) => s.game)!;
  const got = Object.keys(g.achievements).length;
  return (
    <Card title="Conquistas" icon={<Award size={20} />} aside={`${got}/${ACHIEVEMENTS.length}`}>
      <div className="grid auto-sm">
        {ACHIEVEMENTS.map((a) => {
          const at = g.achievements[a.id];
          return (
            <div key={a.id} className="tile" style={{ opacity: at ? 1 : 0.45 }}>
              <div style={{ fontSize: 28, filter: at ? 'none' : 'grayscale(1)' }}>{a.emoji}</div>
              <div className="bold small">{a.name}</div>
              <div className="tiny muted">{a.desc}</div>
              <div className="tiny gold">{at ? `✓ ${fmtDate(at)}` : `+${a.xp} XP`}</div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Config() {
  const setGame = useGame((s) => s.setGame);
  const lastSaved = useGame((s) => s.lastSaved);
  const toast = useGame((s) => s.toast);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const g = useGame((s) => s.game)!;
  return (
    <div className="stack">
      <Card title="Salvamento" icon={<Settings size={20} />}>
        <p className="small muted">O jogo salva automaticamente no navegador a cada mudança{lastSaved ? ` (último: ${new Date(lastSaved).toLocaleTimeString('pt-BR')})` : ''}.</p>
        <div className="row wrap">
          <button className="btn" onClick={() => { saveNow(); toast('Jogo salvo.'); }}>Salvar agora</button>
          <button className="btn" onClick={() => {
            const blob = new Blob([exportSave()], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `minha-vida-meu-futebol-${g.character.firstName.toLowerCase()}.json`;
            a.click();
          }}><Download size={16} /> Exportar save</button>
        </div>
        <textarea className="input mt" rows={3} placeholder="Cole um save exportado para importar" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn mt" onClick={() => toast(importSave(text) ? 'Save importado!' : 'Save inválido.', true)}><Upload size={16} /> Importar</button>
      </Card>
      <Card title="Sobre os dados">
        <p className="small muted" style={{ marginTop: 0 }}>Clubes, estádios, cidades, aeroportos, rodoviárias, companhias aéreas (LATAM, GOL, Azul) e empresas de ônibus (Cometa, 1001, Águia Branca, Gontijo, Catarinense) são reais. <b>Elencos, treinadores, diretorias, resultados, preços, horários, rotas, hospedagens, vagas e eventos são simulados</b> pelo jogo — não há integração com serviços externos. A arquitetura (src/services/providers.ts) está preparada para futuras APIs.</p>
        <p className="tiny dim">Clube: {clubById(g.character.clubId).name} • Temporada {g.league.season}</p>
      </Card>
      <Card title="Novo jogo">
        {confirm ? (
          <div className="row wrap"><span className="small">Isso apaga o progresso atual.</span><button className="btn danger" onClick={() => { setGame(null); saveNow(); }}><Trash2 size={16} /> Apagar e recomeçar</button><button className="btn" onClick={() => setConfirm(false)}>Cancelar</button></div>
        ) : <button className="btn danger" onClick={() => setConfirm(true)}>Começar uma nova vida</button>}
      </Card>
    </div>
  );
}

function HomeCity({ guard }: { guard: (label: string, minutes: number, fn: () => void) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const home = cityById(g.character.homeCityId);
  const [state, setState] = useState(home.state);
  const [cityId, setCityId] = useState(home.id);
  const target = cityById(cityId);
  return (
    <Card title="Cidade onde você mora" icon={<span>📍</span>} aside={`${home.name} – ${home.state}`}>
      <p className="tiny muted">Suas viagens, a volta para casa antes do trabalho e os programas com os amigos partem daqui.</p>
      <div className="row wrap" style={{ gap: 8 }}>
        <select className="input" value={state} onChange={(e) => { setState(e.target.value); setCityId(CITIES.find((c) => c.state === e.target.value)!.id); }}>
          {STATES.map((st) => <option key={st}>{st}</option>)}
        </select>
        <select className="input" value={cityId} onChange={(e) => setCityId(e.target.value)}>
          {CITIES.filter((c) => c.state === state).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="btn" disabled={cityId === home.id} onClick={() => guard('Mudança de cidade', 480, () => run((s) => moveCity(s, cityId)))}>Mudar para {target.name} ({brl(MOVE_CITY_COST)})</button>
      </div>
      <p className="tiny dim">Rodoviária: {target.busStation} • aeroporto(s): {target.airports.map((a) => `${a.code}${a.transferMin >= 90 ? ` (~${Math.floor(a.transferMin / 60)}h${a.transferMin % 60 ? String(a.transferMin % 60).padStart(2, '0') : ''} de estrada)` : ''}`).join(', ')}</p>
    </Card>
  );
}

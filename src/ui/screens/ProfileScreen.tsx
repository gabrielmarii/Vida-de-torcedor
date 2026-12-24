import { VarzeaScreen } from './Varzea';
import { BastidoresScreen } from './Bastidores';
import { useMemo, useState } from 'react';
import { Award, Download, Heart, Home, Settings, Trash2, Upload } from 'lucide-react';
import { useGame, exportSave, importSave, saveNow, startNewSlot } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { EDU_NAMES } from '../../data/jobs';
import { ACHIEVEMENTS, FAN_LEVELS, fanLevel } from '../../data/progression';
import { housingById } from '../../data/lifestyle';
import { PERSONALITIES } from '../../engine/newGame';
import { ageAt, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { LEISURE, conflictsWithWork, leisure, sleep } from '../../engine/actions';
import { Memories } from './Memories';
import { Album } from './Album';
import { StatsScreen } from './StatsScreen';
import { shirtSummary } from '../../engine/shirts';
import { Museum } from './Museum';
import { LendaScreen } from './Lenda';
import { LifeEvents } from './LifeEvents';
import { SagaScreen } from './Saga';
import { FanLifeScreen } from './FanLife';
import { CareerScreen } from './CareerScreen';
import { FoodScreen } from './FoodScreen';
import { HealthScreen } from './HealthScreen';
import { HousingScreen } from './HousingScreen';
import { OnlinePanel } from './Online';
import { onlineAvailable } from '../../online/config';
import { useNav } from '../nav';
import { useSlotsUI } from '../../store/saves';
import { SceneryToggle } from '../components/Scenery';
import { PreAfterScreen } from './PreAfter';
import { PlanScreen, RewardsCard } from './LifePlan';
import { DifficultyCard, GoalsScreen } from './Goals';
import { A11yPanel } from '../components/QuickMenu';
import { Bar, Card, Crest, Meter, GroupTabs, Modal, Stat, usePaged } from '../components/ui';

/** Atividades que ganharam versão completa em Perfil › Saúde. */
const HEALTH_MOVED = new Set(['academia', 'corrida', 'medico', 'terapia']);

type Sub = 'perfil' | 'carreira' | 'stats' | 'memorias' | 'album' | 'museu' | 'eventos' | 'enredo' | 'antesdepois' | 'vida' | 'saude' | 'moradia' | 'comida' | 'torcedor' | 'conquistas' | 'planejar' | 'metas' | 'lenda' | 'varzea' | 'bastidores' | 'online' | 'config';

export function ProfileScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'perfil');
  return (
    <div className="stack">
      <GroupTabs value={sub} onChange={setSub} groups={[
        { id: 'perfil', label: '🙂 Perfil', items: [{ id: 'perfil', label: 'Perfil' }, { id: 'conquistas', label: 'Conquistas' }, { id: 'metas', label: '🎯 Metas' }, { id: 'lenda', label: '🏆 Lenda' }, { id: 'stats', label: '📊 Estatísticas' }, { id: 'museu', label: '🏛️ Museu' }, { id: 'carreira', label: '⚽ Carreira' }] },
        { id: 'vida', label: '🌿 Vida', items: [{ id: 'vida', label: 'Vida pessoal' }, { id: 'moradia', label: '🏠 Moradia' }, { id: 'planejar', label: '🗓️ Planejar' }, { id: 'saude', label: 'Saúde' }, { id: 'comida', label: 'Alimentação' }, { id: 'torcedor', label: 'Vida de torcedor' }, { id: 'enredo', label: '📖 Enredo' }, { id: 'eventos', label: 'Eventos da vida' }, { id: 'antesdepois', label: 'Antes e depois do jogo' }, { id: 'varzea', label: '⚽ Várzea do bairro' }, { id: 'bastidores', label: '🎬 Bastidores' }, { id: 'memorias', label: 'Memórias' }, { id: 'album', label: 'Álbum' }] },
        { id: 'config', label: '⚙️ Jogo', items: [{ id: 'config', label: 'Jogo' }, ...(onlineAvailable() ? [{ id: 'online' as const, label: '🌐 Online' }] : [])] },
      ]} />
      {sub === 'perfil' && <Profile />}
      {sub === 'carreira' && <CareerScreen />}
      {sub === 'stats' && <StatsScreen />}
      {sub === 'museu' && <Museum />}
      {sub === 'memorias' && <Memories />}
      {sub === 'album' && <Album />}
      {sub === 'eventos' && <LifeEvents />}
      {sub === 'enredo' && <SagaScreen />}
      {sub === 'antesdepois' && <PreAfterScreen />}
      {sub === 'varzea' && <VarzeaScreen />}
      {sub === 'bastidores' && <BastidoresScreen />}
      {sub === 'vida' && <Life onFood={() => setSub('comida')} onHome={() => setSub('moradia')} onHealth={() => setSub('saude')} />}
      {sub === 'saude' && <HealthScreen />}
      {sub === 'moradia' && <HousingScreen />}
      {sub === 'comida' && <FoodScreen />}
      {sub === 'torcedor' && <FanLifeScreen />}
      {sub === 'conquistas' && <><RewardsCard /><Achievements /></>}
      {sub === 'metas' && <GoalsScreen />}
      {sub === 'lenda' && <LendaScreen />}
      {sub === 'planejar' && <PlanScreen />}
      {sub === 'online' && <OnlinePanel />}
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
      <ShirtCard />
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

function ShirtCard() {
  const g = useGame((s) => s.game)!;
  const sm = shirtSummary(g);
  if (!sm.total) return null;
  return (
    <Card title="Coleção de camisas" aside={`${sm.total} peças`}>
      <div className="grid g4">
        <Stat label="Clubes" value={sm.clubs} />
        <Stat label="Seleções" value={sm.nations} />
        <Stat label="Raras" value={sm.rare} sub={`${sm.signed} autografadas`} />
        <Stat label="Valor" value={brl(sm.worth)} tone="gold" />
      </div>
    </Card>
  );
}

function Life({ onFood, onHome, onHealth }: { onFood: () => void; onHome: () => void; onHealth: () => void }) {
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
      <Card title="Moradia" icon={<Home size={20} />} aside={<button className="btn sm primary" onClick={onHome}>Abrir</button>}>
        <p className="small muted">Alugar, comprar e financiar, contas da casa, mobília, manutenção e mudança de cidade ficam na aba Moradia.</p>
      </Card>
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
  // as conquistadas primeiro, da mais nova para a mais antiga
  const list = useMemo(() => [...ACHIEVEMENTS].sort((a, b) => (g.achievements[b.id] ?? 0) - (g.achievements[a.id] ?? 0)), [g.achievements]);
  const [shown, more] = usePaged(list, 20);
  return (
    <Card title="Conquistas" icon={<Award size={20} />} aside={`${got}/${ACHIEVEMENTS.length}`}>
      <div className="grid auto-sm">
        {shown.map((a) => {
          const at = g.achievements[a.id];
          return (
            <div key={a.id} className="tile" style={{ opacity: at ? 1 : 0.45 }}>
              <div style={{ fontSize: 28, filter: at ? 'none' : 'grayscale(1)' }}>{a.emoji}</div>
              <div className="bold small">{a.name}</div>
              <div className="tiny muted">{a.desc}</div>
              <div className="tiny gold">{at ? `✓ ${fmtDate(at)}` : `+${a.xp} XP`} • 🎁 {brl(Math.round((a.xp * 3) / 10) * 10)}</div>
            </div>
          );
        })}
      </div>
      {more && <div className="mt">{more}</div>}
    </Card>
  );
}

function Config() {
  const lastSaved = useGame((s) => s.lastSaved);
  const toast = useGame((s) => s.toast);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const g = useGame((s) => s.game)!;
  return (
    <div className="stack">
      <DifficultyCard />
      <Card title="Meus jogos" icon={<Settings size={20} />}>
        <p className="small muted">Vários saves separados: continue, crie, renomeie, duplique ou exclua.</p>
        <button className="btn primary" onClick={() => { useGame.getState().setSpeed(0); void saveNow(); useSlotsUI.getState().setOpen(true); }}>Abrir Meus jogos</button>
      </Card>
      <Card title="Tema e acessibilidade" icon={<Settings size={20} />}>
        <p className="small muted" style={{ marginTop: 0 }}>Tema claro, escuro ou automático, texto maior e alto contraste. Fica salvo neste aparelho.</p>
        <A11yPanel />
      </Card>
      <Card title="Aparência" icon={<Settings size={20} />}>
        <p className="small muted">Fundos ilustrados mudam por tela e acompanham as cores do clube e do campeonato. Desligue se o aparelho estiver lento.</p>
        <SceneryToggle />
      </Card>
      <Card title="Salvamento" icon={<Settings size={20} />}>
        <p className="small muted">O jogo salva automaticamente neste aparelho a cada mudança{lastSaved ? ` (último: ${new Date(lastSaved).toLocaleTimeString('pt-BR')})` : ''}.</p>
        <div className="row wrap">
          <button className="btn" onClick={async () => { if (await saveNow()) toast('Jogo salvo.'); }}>Salvar agora</button>
          <button className="btn" onClick={() => {
            const blob = new Blob([exportSave()], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `minha-vida-meu-futebol-${g.character.firstName.toLowerCase()}.json`;
            a.click();
          }}><Download size={16} /> Exportar save</button>
        </div>
        <textarea className="input mt" rows={3} placeholder="Cole um save exportado para importar" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn mt" onClick={async () => { const done = await importSave(text); toast(done ? 'Save importado!' : 'Save inválido.', done); }}><Upload size={16} /> Importar</button>
      </Card>
      <Card title="Sobre os dados">
        <p className="small muted" style={{ marginTop: 0 }}>Clubes, estádios, cidades, aeroportos, rodoviárias, companhias aéreas (LATAM, GOL, Azul) e empresas de ônibus (Cometa, 1001, Águia Branca, Gontijo, Catarinense) são reais. <b>Elencos, treinadores, diretorias, resultados, preços, horários, rotas, hospedagens, vagas e eventos são simulados</b> pelo jogo — não há integração com serviços externos.</p>
        <p className="tiny dim">Clube: {clubById(g.character.clubId).name} • Temporada {g.league.season}</p>
      </Card>
      <Card title="Novo jogo">
        {confirm ? (
          <div className="row wrap"><span className="small">O jogo atual fica guardado em Meus jogos.</span><button className="btn danger" onClick={() => { startNewSlot(); useSlotsUI.getState().setCreating(true); }}><Trash2 size={16} /> Começar outro jogo</button><button className="btn" onClick={() => setConfirm(false)}>Cancelar</button></div>
        ) : <button className="btn danger" onClick={() => setConfirm(true)}>Começar uma nova vida</button>}
      </Card>
    </div>
  );
}


import { useEffect, useState } from 'react';
import { Tip } from '../tips';
import { Modal } from './ui';
import { ecoActive, getEco, setEco, weakDevice, type EcoMode } from '../perf';
import { compactStorage, refreshUsage, storageUsage } from '../../store/saves';
import { clearErrors, errorReport, readErrors } from '../../store/errorLog';
import { useGame } from '../../store/gameStore';

const ECO: { id: EcoMode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Automático', hint: 'Liga sozinho se o aparelho for fraco ou ficar lento.' },
  { id: 'on', label: 'Ligado', hint: 'Sempre menos animação, sem desfoque, campo ao vivo mais leve.' },
  { id: 'off', label: 'Desligado', hint: 'Visual completo, mesmo em aparelho fraco.' },
];

const num = (n: number, d: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: d });
const fmtSize = (n: number) => (n >= 1e9 ? `${num(n / 1e9, 0)} GB` : `${num(n / 1e6, 1)} MB`);

/** Botão + janela "Aparelho e estabilidade": modo economia explicado, uso do armazenamento e relatório de erros. */
export function DeviceHealthButton() {
  const [open, setOpen] = useState(false);
  const errs = readErrors().length;
  return (
    <>
      <button className="btn eco-btn" onClick={() => setOpen(true)}>
        🛠️ Aparelho e estabilidade
        <small style={{ display: 'block', opacity: 0.7 }}>Economia, armazenamento do save{errs ? `, ${errs} erro(s) registrado(s)` : ' e relatório de erros'}.</small>
      </button>
      {open && <DeviceHealth onClose={() => setOpen(false)} />}
    </>
  );
}

export function DeviceHealth({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<EcoMode>(getEco);
  const [, bump] = useState(0);
  const [packing, setPacking] = useState(false);
  useEffect(() => { void refreshUsage().then(() => bump((n) => n + 1)); }, []);
  const toast = useGame((s) => s.toast);
  const u = storageUsage();
  const errs = readErrors();
  const active = ecoActive(mode);
  const why = mode === 'on' ? 'ligado por você' : mode === 'off' ? 'desligado por você' : weakDevice() ? 'aparelho com poucos recursos' : active ? 'o jogo mediu lentidão' : 'aparelho forte';
  const copy = async () => {
    const txt = errorReport([`Economia: ${mode}${active ? ' (ativa)' : ''}`, `Armazenamento: ${fmtSize(u.used)} (${u.pct}%)`]);
    try { await navigator.clipboard.writeText(txt); toast('Relatório copiado. Cole numa mensagem.'); } catch { toast('Não consegui copiar. Selecione o texto abaixo.', false); }
  };
  return (
    <Modal title="Aparelho e estabilidade" onClose={onClose}>
      <div className="stack">
        <div className="card flat">
          <b>🔋 Modo economia</b>
          <Tip className="small muted" style={{ margin: '4px 0' }}>
            Agora: <b>{active ? 'ATIVO' : 'inativo'}</b> ({why}). Ativo = sem desfoque, animações curtas, campo ao vivo a 15 quadros/s e menos efeitos. Não muda o jogo, só o visual.
          </Tip>
          <div className="row wrap" style={{ gap: 6 }}>
            {ECO.map((o) => (
              <button key={o.id} className={`btn${mode === o.id ? ' primary' : ''}`} onClick={() => { setEco(o.id); setMode(o.id); }}>{o.label}</button>
            ))}
          </div>
          <p className="tiny dim" style={{ margin: '6px 0 0' }}>{ECO.find((o) => o.id === mode)?.hint}</p>
        </div>
        <div className="card flat">
          <b>💾 Armazenamento do save</b>
          <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,.12)', margin: '8px 0', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(1, u.pct)}%`, height: '100%', background: u.pct >= 80 ? '#e5484d' : u.pct >= 60 ? '#f5a524' : '#30a46c' }} />
          </div>
          <p className="small muted" style={{ margin: 0 }}>Seus jogos ocupam {fmtSize(u.used)}{u.limit ? ` de até ${fmtSize(u.limit)}` : ''}. {u.pct >= 80 ? 'Perto do limite: compacte, exporte e apague saves antigos.' : 'Tudo certo.'}</p>
          <Tip className="tiny dim" style={{ margin: '4px 0 0' }}>O jogo também guarda um backup automático de cada save (a cada 10 min). Restaure em Meus jogos.</Tip>
          <button className="btn mt" disabled={packing} onClick={async () => { setPacking(true); const freed = await compactStorage(); setPacking(false); toast(freed > 0 ? `Compactado: ${fmtSize(freed)} liberados.` : 'Nada para compactar.'); }}>{packing ? 'Compactando…' : 'Compactar saves antigos'}</button>
        </div>
        <div className="card flat">
          <b>🐞 Relatório de erros</b>
          <p className="small muted" style={{ margin: '4px 0' }}>{errs.length ? `${errs.length} erro(s) registrado(s) neste aparelho.` : 'Nenhum erro registrado.'}</p>
          {errs.length > 0 && (
            <pre className="tiny dim" style={{ maxHeight: 140, overflow: 'auto', whiteSpace: 'pre-wrap', margin: '4px 0' }}>
              {errs.slice(-5).map((e) => `${new Date(e.t).toLocaleTimeString('pt-BR')} ${e.where}: ${e.msg}`).join('\n')}
            </pre>
          )}
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn" onClick={copy}>Copiar relatório</button>
            {errs.length > 0 && <button className="btn" onClick={() => { clearErrors(); bump((n) => n + 1); }}>Limpar</button>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

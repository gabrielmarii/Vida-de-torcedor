import { createContext, useCallback, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { create } from 'zustand';
import { useMenuPrefs } from './menuPrefs';

/**
 * Explicações sob demanda. O jogo mostra só o essencial; tudo que apenas explica como algo funciona vai em <Tip>,
 * que fica escondido até o jogador tocar no "?" (barra do topo na tela, cabeçalho nas janelas).
 * Avisos, custos e consequências na hora de decidir NÃO são dica: continuam à vista.
 */
type Register = () => () => void;

/** Quantas dicas a tela atual tem: o "?" do topo só aparece quando há o que explicar. */
const useScreenTips = create<{ n: number }>(() => ({ n: 0 }));
const registerScreen: Register = () => {
  useScreenTips.setState((s) => ({ n: s.n + 1 }));
  return () => useScreenTips.setState((s) => ({ n: s.n - 1 }));
};
const TipScope = createContext<Register>(registerScreen);

export function Tip({ as: As = 'p', className, style, children }: { as?: 'p' | 'div' | 'span' | 'small'; className?: string; style?: CSSProperties; children: ReactNode }) {
  const register = useContext(TipScope);
  const on = useMenuPrefs((s) => s.tips);
  useEffect(register, [register]);
  return on ? <As className={`${className ?? ''} tip`} style={style}>{children}</As> : null;
}

function HelpToggle() {
  const on = useMenuPrefs((s) => s.tips);
  const set = useMenuPrefs((s) => s.setTips);
  const label = on ? 'Esconder explicações' : 'Explicar esta tela';
  return <button type="button" className={`icon-btn help-btn ${on ? 'on' : ''}`} aria-pressed={on} title={label} aria-label={label} onClick={() => set(!on)}><HelpCircle size={17} /></button>;
}

/** "?" da tela atual (barra do topo). */
export function ScreenHelp() {
  return useScreenTips((s) => s.n > 0) ? <HelpToggle /> : null;
}

/** Escopo próprio para uma janela: devolve o Provider e o "?" dela (null se a janela não tem dicas). */
export function useTipScope(): [(children: ReactNode) => ReactNode, ReactNode] {
  const [n, setN] = useState(0);
  const register = useCallback<Register>(() => { setN((x) => x + 1); return () => setN((x) => x - 1); }, []);
  const wrap = useMemo(() => (children: ReactNode) => <TipScope.Provider value={register}>{children}</TipScope.Provider>, [register]);
  return [wrap, n > 0 ? <HelpToggle /> : null];
}

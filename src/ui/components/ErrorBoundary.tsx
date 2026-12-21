import { isChunkError, reloadOnceForNewVersion } from '../chunkReload';
import { logError } from '../../store/errorLog';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Segura erro de render de uma aba: só a aba mostra o aviso, o menu e o jogo continuam.
 * Use com `key` (aba + sub-aba) para trocar de tela limpar o erro.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; onHome?: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkError(error)) reloadOnceForNewVersion(); else logError('tela', error); console.error('Erro na tela:', error, info.componentStack); }

  render() {
    if (!this.state.error) return this.props.children;
    if (isChunkError(this.state.error)) {
      return (
        <div className="card" role="alert" style={{ margin: 16, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>Nova versão disponível</h3>
          <p className="small muted">Seu jogo está salvo. Recarregue para atualizar.</p>
          <button className="btn" onClick={() => window.location.reload()}>Recarregar</button>
        </div>
      );
    }
    return (
      <div className="card" role="alert" style={{ margin: 16, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Esta tela travou</h3>
        <p className="small muted">O resto do jogo está salvo e funcionando. Tente de novo ou volte ao Início.</p>
        <p className="tiny dim" style={{ wordBreak: 'break-word' }}>{this.state.error.message}</p>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn" onClick={() => this.setState({ error: null })}>Tentar de novo</button>
          {this.props.onHome && <button className="btn" onClick={() => { this.setState({ error: null }); this.props.onHome!(); }}>Voltar ao Início</button>}
        </div>
      </div>
    );
  }
}

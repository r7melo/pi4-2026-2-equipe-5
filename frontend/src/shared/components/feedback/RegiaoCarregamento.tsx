import { Component, Suspense, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import FeedbackLoading from './FeedbackLoading';
import FeedbackErro from './FeedbackErro';

class FalhaCarregamento extends Component<{ children: ReactNode; rota: string }, { falhou: boolean; rota: string }> {
  state = { falhou: false, rota: this.props.rota };
  static getDerivedStateFromError() { return { falhou: true }; }
  static getDerivedStateFromProps(props: { rota: string }, estado: { rota: string }) {
    return props.rota !== estado.rota ? { falhou: false, rota: props.rota } : null;
  }
  render() {
    return this.state.falhou ? <FeedbackErro titulo="Não foi possível abrir esta página" mensagem="Verifique sua conexão e tente novamente."
      onTentarNovamente={() => window.location.reload()} /> : this.props.children;
  }
}

export function RegiaoCarregamento({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <FalhaCarregamento rota={pathname}><Suspense fallback={<FeedbackLoading mensagem="Carregando página..." />}>{children}</Suspense></FalhaCarregamento>;
}

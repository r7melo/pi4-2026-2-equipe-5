import { TempoContext } from "@/shared/contexts/TempoContext";
import type { ContextType } from "react";
import { Component, type ReactNode } from "react";
import FeedbackErro from "./FeedbackErro";
import { ErroTemporal } from "@/shared/lib/datas/instantes";

/** Isola falhas temporais de uma região, preservando autenticação e navegação das demais rotas. */
export class RegiaoTemporal extends Component<{ children: ReactNode }, { erro: Error | null }> {
  static contextType = TempoContext;
  declare context: ContextType<typeof TempoContext>;
  state: { erro: Error | null } = { erro: null };
  static getDerivedStateFromError(erro: unknown) {
    if (!(erro instanceof ErroTemporal)) throw erro;
    return { erro };
  }
  render() {
    return this.state.erro
      ? <FeedbackErro titulo="Não foi possível interpretar as datas" mensagem={this.state.erro.message}
          onTentarNovamente={() => { this.context?.atualizar(); this.setState({ erro: null }); }} />
      : this.props.children;
  }
}

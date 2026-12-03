/**
 * Fase do ciclo de submissão do reagendamento via gaveta.
 */
export type FaseReagendamento = "livre" | "salvando" | "sincronizando" | "recuperacao";

/**
 * Propriedades do formulário acessível de reagendamento da data inicial.
 */
export interface FormularioReagendamentoProps {
  tarefaId: number;
  dataInicio: string;
  canEdit: boolean;
  onCancelar: () => void;
  onReagendar?: (id: number, novaDataInicio: string) => Promise<boolean | null>;
  reagendamentoBloqueado?: boolean;
  reagendamentoFase?: FaseReagendamento;
  avisoReagendamento?: string | null;
}

/**
 * Propriedades puramente visuais do painel de prontidão operacional.
 * Recebe dados desidratados e derivados, sem criar dependência direta com hooks de obras.
 */
export interface PainelProntidaoProps {
  materialStatus?: string | null;
  parecerHomologacao?: string | null;
  registroTecnico?: string | null;
  prazoVistoria?: string | null;
}

import type { Programacao } from "@/shared/types/programacoes";
import type { ResumoObraConflito } from "@/shared/lib/conflitosCronograma";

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
  programacoes: Programacao[];
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>;
  podeEditar?: () => boolean;
  onReagendar?: (id: number, novaDataInicio: string, assinaturaRevisada?: string) => Promise<boolean | null>;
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

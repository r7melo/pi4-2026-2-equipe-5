import { exigirInstanteISO, compararInstantes } from "@/shared/lib/datas/instantes";
import type { ComentarioObra, HistoricoObra } from "../types/obras";

export interface DescricaoEventoHistorico {
  titulo: string;
  destaque?: string;
}

export type ItemTimelineObra =
  | {
      tipo: "comentario";
      id: string;
      timestamp: string;
      comentario: ComentarioObra;
    }
  | {
      tipo: "historico";
      id: string;
      timestamp: string;
      historico: HistoricoObra;
    };


export function descreverEventoHistorico(
  h: HistoricoObra
): DescricaoEventoHistorico {
  if (h.tipoAcao === "ManutencaoConcluida") {
    return { titulo: "Manutenção concluída em campo" };
  }
  if (h.tipoAcao === "Comentario") {
    return { titulo: "Comentário registrado na linha do tempo" };
  }
  if (h.tipoAcao === "Cadastro") {
    return { titulo: "Obra cadastrada no sistema" };
  }
  if (h.tipoAcao === "EdicaoObra") {
    return { titulo: "Dados cadastrais da obra atualizados" };
  }
  if (h.tipoAcao === "AlteracaoFinanceira") {
    return { titulo: "Lançamento financeiro atualizado" };
  }
  if (h.tipoAcao === "MudancaStatus" && h.statusNovo) {
    return {
      titulo: `Status alterado de ${h.statusAnterior || "Início"} para`,
      destaque: h.statusNovo,
    };
  }
  return { titulo: "Atualização registrada na obra" };
}

export function montarTimelineCronologica(
  comentarios?: ComentarioObra[],
  historico?: HistoricoObra[]
): ItemTimelineObra[] {
  const itensComentarios: ItemTimelineObra[] = (comentarios ?? []).map((comentario) => ({
    tipo: "comentario",
    id: `c-${comentario.id}`,
    timestamp: exigirInstanteISO(comentario.dataRegistro),
    comentario,
  }));

  const itensHistorico: ItemTimelineObra[] = (historico ?? []).map((item) => ({
    tipo: "historico",
    id: `h-${item.id}`,
    timestamp: exigirInstanteISO(item.dataAlteracao),
    historico: item,
  }));

  return [...itensHistorico, ...itensComentarios].sort((a, b) => compararInstantes(a.timestamp, b.timestamp) || a.id.localeCompare(b.id));
}

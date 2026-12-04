import { z } from "zod";
import { COLUNAS_KANBAN, TRANSICOES_VALIDAS } from "@/shared/constants/kanbanStatus";
import { compararInstantes, dataCivilDoInstante, instanteISOValido } from "@/shared/lib/datas/instantes";

const id = z.number().int().positive().refine(Number.isSafeInteger);
const status = z.enum(COLUNAS_KANBAN.map(coluna => coluna.id));
const detalheSchema = z.object({ id, status });
const acao = z.enum(["Cadastro", "MudancaStatus", "Comentario", "ManutencaoConcluida", "AlteracaoFinanceira"]);
const eventoSchema = z.object({
  id, obraId: id, tipoAcao: acao,
  statusAnterior: z.string().nullable(), statusNovo: z.string().nullable(),
  dataAlteracao: z.string().refine(instanteISOValido),
});
export type EvidenciaConclusao =
  | { estado: "confirmada"; instante: string; dataCivil: string }
  | { estado: "inconsistente" | "indisponivel" };

/** Histórico é prova do ciclo atual; previsão e texto livre não são fontes de conclusão. */
export function extrairConclusao(obraId: number, detalhe: unknown, historico: unknown): EvidenciaConclusao {
  const obra = detalheSchema.safeParse(detalhe);
  const eventos = eventoSchema.array().safeParse(historico);
  if (!obra.success || obra.data.id !== obraId || obra.data.status !== "Concluido" || !eventos.success)
    return { estado: "inconsistente" };
  const ids = new Set<number>();
  for (const evento of eventos.data) {
    if (evento.obraId !== obraId || ids.has(evento.id)) return { estado: "inconsistente" };
    if (evento.tipoAcao !== "MudancaStatus" && evento.tipoAcao !== "Cadastro" && (evento.statusAnterior !== null || evento.statusNovo !== null)) return { estado: "inconsistente" };
    ids.add(evento.id);
  }
  const transicoes = eventos.data.filter(evento => evento.tipoAcao === "MudancaStatus")
    .toSorted((a, b) => compararInstantes(a.dataAlteracao, b.dataAlteracao) || a.id - b.id);
  let anterior: string | undefined;
  for (const evento of transicoes) {
    const origem = status.safeParse(evento.statusAnterior);
    const destino = status.safeParse(evento.statusNovo);
    if (!origem.success || !destino.success || !TRANSICOES_VALIDAS[origem.data].includes(destino.data) ||
        (anterior !== undefined && evento.statusAnterior !== anterior)) return { estado: "inconsistente" };
    anterior = evento.statusNovo ?? undefined;
  }
  const ultima = transicoes.at(-1);
  if (!ultima || ultima.statusNovo !== "Concluido") return { estado: "inconsistente" };
  return { estado: "confirmada", instante: ultima.dataAlteracao, dataCivil: dataCivilDoInstante(Date.parse(ultima.dataAlteracao)) };
}

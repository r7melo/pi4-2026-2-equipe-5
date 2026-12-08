import type { Programacao } from "@/shared/types/programacoes";
import type { ProgramacaoCompartilhada } from "@/shared/types/compartilhamentoCronograma";
import type { GanttFiltrosAvancados, GanttTask } from "../types/gantt";
import type { MapaHomologacoesGantt, ObraGanttResumo } from "../types/visaoCronograma";
import { dataCivilParaGantt, fimCivilParaGanttExclusivo } from "./datasGantt";
import { diasUteisCivis } from "@/shared/lib/datas/civil";
import { resumirEquipe } from "@/shared/lib/equipeTemporal";
import {
  detectarConflitosProgramacoes,
  formatarResumoConflito,
  type ResumoObraConflito,
} from "@/shared/lib/conflitosCronograma";
import { materialEstaPronto } from "./prontidaoObra";
import { calcularJanelaProgramacoes } from "./janelaProgramacoes";

export interface EntradaProjecaoCronograma {
  programacoes?: readonly Programacao[] | null;
  obras?: readonly ObraGanttResumo[] | null;
  homologacoesMap?: MapaHomologacoesGantt | null;
  filtros?: GanttFiltrosAvancados;
  hojeCivil: string;
  modoApresentacao?: boolean;
}

function contarFiltros(filtros: GanttFiltrosAvancados): number {
  return [
    filtros.termoBusca, filtros.categoria, filtros.instaladorId, filtros.statusObra,
    filtros.prioridade !== undefined, filtros.responsavel,
    filtros.dataInicioDe, filtros.dataInicioAte, filtros.dataFimDe, filtros.dataFimAte,
    filtros.statusMaterial && filtros.statusMaterial !== "todos", filtros.apenasAtrasadas,
  ].filter(Boolean).length;
}

function correspondeAosFiltros(
  p: Programacao,
  obra: ObraGanttResumo | undefined,
  filtros: GanttFiltrosAvancados,
  hojeCivil: string,
): boolean {
  if (filtros.instaladorId && !p.equipe?.integrantes.some(i => i.usuarioId === filtros.instaladorId)) return false;
  if (filtros.dataInicioDe && p.dataInicio < filtros.dataInicioDe) return false;
  if (filtros.dataInicioAte && p.dataInicio > filtros.dataInicioAte) return false;
  if (filtros.dataFimDe && p.dataFim < filtros.dataFimDe) return false;
  if (filtros.dataFimAte && p.dataFim > filtros.dataFimAte) return false;
  if (filtros.prioridade !== undefined && p.prioridade !== filtros.prioridade) return false;

  const termo = filtros.termoBusca?.toLowerCase().trim();
  if (termo && !(
    obra?.clienteNome?.toLowerCase().includes(termo) || String(p.obraId).includes(termo) ||
    String(p.id).includes(termo) || obra?.categoria?.toLowerCase().includes(termo) ||
    p.equipe?.integrantes.some(i => i.nome.toLowerCase().includes(termo))
  )) return false;

  if (filtros.categoria && obra?.categoria !== filtros.categoria) return false;
  if (filtros.statusObra && obra?.status !== filtros.statusObra) return false;
  const responsavel = filtros.responsavel?.toLowerCase().trim();
  if (responsavel && !obra?.atualizadoPor?.toLowerCase().includes(responsavel)) return false;
  if (filtros.statusMaterial && filtros.statusMaterial !== "todos") {
    const pronto = materialEstaPronto(obra?.status);
    if (filtros.statusMaterial === "pronto" ? !pronto : pronto) return false;
  }
  if (filtros.apenasAtrasadas && !(p.dataFim < hojeCivil && obra?.status !== "Concluido")) return false;
  return true;
}

function projetarIntervalo(p: Pick<Programacao, "id" | "obraId" | "dataInicio" | "dataFim">) {
  const duracao = diasUteisCivis(p.dataInicio, p.dataFim);
  return {
    id: p.id,
    obraId: p.obraId,
    start_date: dataCivilParaGantt(p.dataInicio),
    end_date: fimCivilParaGanttExclusivo(p.dataFim),
    dataFimInclusiva: p.dataFim,
    duration: duracao,
    duracaoDias: duracao,
  };
}

/**
 * Projeta a visão interna sem alterar entradas. A janela e as opções de instaladores
 * vêm da base completa, para aplicar um filtro não deslocar a régua nem apagar opções.
 * A apresentação ignora os filtros operacionais e preserva a ordem recebida.
 */
export function projetarCronograma({
  programacoes = [], obras = [], homologacoesMap, filtros = {}, hojeCivil, modoApresentacao = false,
}: EntradaProjecaoCronograma) {
  const base = programacoes ?? [];
  const obrasPorId = new Map<number, ObraGanttResumo>();
  const obrasConflito = new Map<number, ResumoObraConflito>();
  for (const obra of obras ?? []) {
    const id = Number(obra.id);
    // Preserva a primeira ocorrência, como o find usado anteriormente.
    if (!obrasPorId.has(id)) {
      obrasPorId.set(id, obra);
      obrasConflito.set(id, { nome: obra.clienteNome, status: obra.status });
    }
  }
  const mapaConflitos = detectarConflitosProgramacoes(base, obrasConflito);
  const programacoesVisiveis = base.filter(p => modoApresentacao ||
    correspondeAosFiltros(p, obrasPorId.get(p.obraId), filtros, hojeCivil));
  const tarefas: GanttTask[] = programacoesVisiveis.map(p => {
    const obra = obrasPorId.get(p.obraId);
    const resumo = p.equipe ? resumirEquipe(p.equipe, p.dataInicio, p.dataFim) : null;
    const conflitosProg = mapaConflitos.porProgramacao.get(p.id);
    return Object.assign(projetarIntervalo(p), {
      type: "task" as const,
      text: obra?.clienteNome || `Obra ${p.obraId}`,
      nomeEquipe: p.equipe ? `${p.equipe.integrantes.length}/${p.equipe.pessoasPrevistas} pessoas vinculadas` : "Equipe não informada",
      equipeRotulo: p.equipe ? `${p.equipe.integrantes.length}/${p.equipe.pessoasPrevistas}` : undefined,
      pessoasFaltantes: resumo?.faltantes,
      integrantesNomes: p.equipe?.integrantes.map(i => i.nome) ?? [],
      integrantesIds: p.equipe?.integrantes.map(i => i.usuarioId) ?? [],
      nomeCliente: obra?.clienteNome,
      paineis: obra?.quantidadePaineis,
      statusObra: obra?.status,
      materialPronto: materialEstaPronto(obra?.status),
      homologacaoOk: homologacoesMap?.[p.obraId]?.parecerAcesso === "Aprovado",
      temConflito: Boolean(conflitosProg?.length),
      resumoConflito: conflitosProg?.length ? formatarResumoConflito(conflitosProg) : undefined,
    });
  });
  const instaladoresPorId = new Map<number, { id: number; nome: string }>();
  for (const p of base) {
    for (const integrante of p.equipe?.integrantes ?? []) {
      instaladoresPorId.set(integrante.usuarioId, { id: integrante.usuarioId, nome: integrante.nome });
    }
  }
  return {
    tarefas,
    programacoesVisiveis,
    janela: calcularJanelaProgramacoes(base),
    instaladoresDisponiveis: [...instaladoresPorId.values()],
    obrasAptas: (obras ?? []).filter(o =>
      ["Separado", "EmAndamento", "Assistencia"].includes(o.status ?? "") && (o.quantidadePaineis ?? 0) > 0),
    totalFiltrosAtivos: contarFiltros(filtros),
    conflitos: mapaConflitos.obrasComConflito,
    totalConflitos: mapaConflitos.obrasComConflito.length,
    obrasConflito,
  };
}

/** A API já restringe o período. Esta entrada não recebe obras, usuários ou filtros privados. */
export function projetarCronogramaPublico(programacoes?: readonly ProgramacaoCompartilhada[] | null): GanttTask[] {
  return (programacoes ?? []).map(p => Object.assign(projetarIntervalo(p), {
    text: `Obra ${p.obraId}`,
    nomeCliente: `Obra ${p.obraId}`,
    nomeEquipe: `${p.equipe.pessoasAlocadas}/${p.equipe.pessoasPrevistas} pessoas`,
  }));
}

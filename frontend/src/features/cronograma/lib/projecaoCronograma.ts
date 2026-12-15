import type { Programacao } from "@/shared/types/programacoes";
import type { ProgramacaoCompartilhada } from "@/shared/types/compartilhamentoCronograma";
import type { GanttFiltrosAvancados, GanttTask } from "../types/gantt";
import type { MapaHomologacoesGantt, ObraGanttResumo } from "../types/visaoCronograma";
import { dataCivilParaGantt, fimCivilParaGanttExclusivo } from "./datasGantt";
import { diasUteisCivis } from "@/shared/lib/datas/civil";
import { calcularDerivadosProgramacao, criarCacheDerivadosProgramacao } from "./derivadosProgramacao";
import {
  detectarConflitosProgramacoes,
  formatarResumoConflito,
  type ResumoObraConflito,
} from "@/shared/lib/conflitosCronograma";
import { materialEstaPronto } from "./prontidaoObra";
import { calcularJanelaProgramacoes } from "./janelaProgramacoes";
import { obraAptaParaProgramar } from '@/shared/lib/programacaoObra';
import { etapaObraCronograma } from './etapaObra';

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
  textosBusca: readonly string[],
): boolean {
  if (filtros.instaladorId && !p.equipe?.integrantes.some(i => i.usuarioId === filtros.instaladorId)) return false;
  if (filtros.dataInicioDe && p.dataInicio < filtros.dataInicioDe) return false;
  if (filtros.dataInicioAte && p.dataInicio > filtros.dataInicioAte) return false;
  if (filtros.dataFimDe && p.dataFim < filtros.dataFimDe) return false;
  if (filtros.dataFimAte && p.dataFim > filtros.dataFimAte) return false;
  if (filtros.prioridade !== undefined && p.prioridade !== filtros.prioridade) return false;

  const termo = filtros.termoBusca?.toLowerCase().trim();
  if (termo && !textosBusca.some(texto => texto.includes(termo))) return false;

  if (filtros.categoria && obra?.categoria !== filtros.categoria) return false;
  if (filtros.statusObra && etapaObraCronograma(obra) !== filtros.statusObra) return false;
  const responsavel = filtros.responsavel?.toLowerCase().trim();
  if (responsavel && !obra?.atualizadoPor?.toLowerCase().includes(responsavel)) return false;
  if (filtros.statusMaterial && filtros.statusMaterial !== "todos") {
    const pronto = materialEstaPronto(etapaObraCronograma(obra));
    if (filtros.statusMaterial === "pronto" ? !pronto : pronto) return false;
  }
  const etapa = etapaObraCronograma(obra);
  if (filtros.apenasAtrasadas && !(p.dataFim < hojeCivil && etapa !== "Concluido" && etapa !== "AssistenciaConcluida")) return false;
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
export function prepararBaseCronograma(
  { programacoes = [], obras = [] }: Pick<EntradaProjecaoCronograma, "programacoes" | "obras">,
  obterDerivados = calcularDerivadosProgramacao,
) {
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
  const textosBusca = new Map(base.map(p => {
    const obra = obrasPorId.get(p.obraId);
    return [p, [obra?.clienteNome ?? "", String(p.obraId), String(p.id), obra?.categoria ?? "",
      ...(p.equipe?.integrantes.map(i => i.nome) ?? [])].map(texto => texto.toLowerCase())] as const;
  }));
  const instaladoresPorId = new Map<number, { id: number; nome: string }>();
  for (const p of base) {
    for (const integrante of p.equipe?.integrantes ?? []) {
      instaladoresPorId.set(integrante.usuarioId, { id: integrante.usuarioId, nome: integrante.nome });
    }
  }
  return {
    programacoes: base, obrasPorId, obrasConflito, mapaConflitos, textosBusca, obterDerivados,
    janela: calcularJanelaProgramacoes(base), instaladoresDisponiveis: [...instaladoresPorId.values()],
    obrasAptas: (obras ?? []).filter(obraAptaParaProgramar),
  };
}

export function criarPreparadorBaseCronograma() {
  const obterDerivados = criarCacheDerivadosProgramacao();
  return (entrada: Pick<EntradaProjecaoCronograma, "programacoes" | "obras">) => prepararBaseCronograma(entrada, obterDerivados);
}

export function filtrarProjetarCronograma(
  base: ReturnType<typeof prepararBaseCronograma>,
  { homologacoesMap, filtros = {}, hojeCivil, modoApresentacao = false }: Omit<EntradaProjecaoCronograma, "programacoes" | "obras">,
) {
  const { obrasPorId, obrasConflito, mapaConflitos } = base;
  const programacoesVisiveis = base.programacoes.filter(p => modoApresentacao ||
    correspondeAosFiltros(p, obrasPorId.get(p.obraId), filtros, hojeCivil, base.textosBusca.get(p) ?? []));
  const tarefas: GanttTask[] = programacoesVisiveis.map(p => {
    const obra = obrasPorId.get(p.obraId);
    const derivados = base.obterDerivados(p);
    const conflitosProg = mapaConflitos.porProgramacao.get(p.id);
    return {
      id: p.id, obraId: p.obraId,
      // O Gantt pode alterar Dates recebidas; o cache guarda somente instantes e cada projeção entrega cópias.
      start_date: new Date(derivados.inicioMs), end_date: new Date(derivados.fimMs),
      dataFimInclusiva: p.dataFim, duration: derivados.duracao, duracaoDias: derivados.duracao,
      type: "task" as const,
      text: obra?.clienteNome || `Obra ${p.obraId}`,
      nomeEquipe: p.equipe ? `${p.equipe.integrantes.length}/${p.equipe.pessoasPrevistas} pessoas vinculadas` : "Equipe não informada",
      equipeRotulo: p.equipe ? `${p.equipe.integrantes.length}/${p.equipe.pessoasPrevistas}` : undefined,
      pessoasFaltantes: derivados.faltantes,
      integrantesNomes: p.equipe?.integrantes.map(i => i.nome) ?? [],
      integrantesIds: p.equipe?.integrantes.map(i => i.usuarioId) ?? [],
      nomeCliente: obra?.clienteNome,
      paineis: obra?.quantidadePaineis ?? undefined,
      statusObra: obra?.status,
      subStatusPosObra: obra?.subStatusPosObra ?? null,
      materialPronto: materialEstaPronto(etapaObraCronograma(obra)),
      homologacaoOk: homologacoesMap?.[p.obraId]?.parecerAcesso === "Aprovado",
      temConflito: Boolean(conflitosProg?.length),
      resumoConflito: conflitosProg?.length ? formatarResumoConflito(conflitosProg) : undefined,
    };
  });
  return {
    tarefas,
    programacoesVisiveis,
    janela: base.janela,
    instaladoresDisponiveis: base.instaladoresDisponiveis,
    obrasAptas: base.obrasAptas,
    totalFiltrosAtivos: contarFiltros(filtros),
    conflitos: mapaConflitos.obrasComConflito,
    totalConflitos: mapaConflitos.obrasComConflito.length,
    obrasConflito,
  };
}

export function projetarCronograma(entrada: EntradaProjecaoCronograma) {
  return filtrarProjetarCronograma(prepararBaseCronograma(entrada), entrada);
}

/** A API já restringe o período. Esta entrada não recebe obras, usuários ou filtros privados. */
export function projetarCronogramaPublico(programacoes?: readonly ProgramacaoCompartilhada[] | null): GanttTask[] {
  return (programacoes ?? []).map(p => Object.assign(projetarIntervalo(p), {
    text: `Obra ${p.obraId}`,
    nomeCliente: `Obra ${p.obraId}`,
    nomeEquipe: `${p.equipe.pessoasAlocadas}/${p.equipe.pessoasPrevistas} pessoas`,
  }));
}

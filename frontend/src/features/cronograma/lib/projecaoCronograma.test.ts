import { describe, expect, it, vi } from "vitest";
import * as datasGantt from "./datasGantt";
import type { Programacao } from "@/shared/types/programacoes";
import type { ProgramacaoCompartilhada } from "@/shared/types/compartilhamentoCronograma";
import type { GanttFiltrosAvancados } from "../types/gantt";
import type { ObraGanttResumo } from "../types/visaoCronograma";
import { obterPeriodoCivilGantt } from "./datasGantt";
import { criarPreparadorBaseCronograma, filtrarProjetarCronograma, projetarCronograma, projetarCronogramaPublico } from "./projecaoCronograma";

function programacao(
  id: number, obraId: number, dataInicio: string, dataFim: string,
  prioridade: number, pessoas: { usuarioId: number; nome: string }[],
): Programacao {
  return {
    id, obraId, dataInicio, dataFim, prioridade,
    equipe: {
      pessoasPrevistas: 2, pessoasAlocadas: pessoas.length,
      pessoasFaltantes: Math.max(0, 2 - pessoas.length), pessoaDia: 0,
      integrantes: pessoas.map(p => ({ ...p, dataEntrada: dataInicio, dataSaida: dataFim })),
    },
  };
}

function cenario() {
  const programacoes = [
    programacao(1, 301, "2026-12-01", "2026-12-04", 0, [{ usuarioId: 11, nome: "Ana" }, { usuarioId: 12, nome: "Beto" }]),
    programacao(2, 302, "2026-12-07", "2026-12-09", 1, [{ usuarioId: 13, nome: "Cris" }]),
    programacao(3, 303, "2026-11-23", "2026-11-25", 2, [{ usuarioId: 11, nome: "Ana Silva" }]),
    programacao(4, 999, "2026-12-01", "2026-12-03", 1, [{ usuarioId: 14, nome: "Dora" }]),
  ];
  const obras: ObraGanttResumo[] = [
    { id: "301", clienteNome: "Casa Aurora", categoria: "Residencial", status: "Separado", atualizadoPor: "Bruno", quantidadePaineis: 18 },
    { id: 302, clienteNome: "Mercado Horizonte", categoria: "Comercial", status: "EmAndamento", atualizadoPor: "Carla", quantidadePaineis: 27 },
    { id: 303, clienteNome: "Condomínio Concluído", categoria: "Residencial", status: "Concluido", quantidadePaineis: 9 },
    { id: 304, status: "Assistencia", quantidadePaineis: 5 },
    { id: 305, status: "Separado", quantidadePaineis: 0 },
  ];
  return { programacoes, obras, hojeCivil: "2026-12-05" };
}

describe("reutilização dos derivados", () => {
  it("equivale à projeção sem cache, inclusive após mutação em memória e Date externo", () => {
    const entrada = cenario();
    const preparar = criarPreparadorBaseCronograma();
    const projetar = () => filtrarProjetarCronograma(preparar(entrada), entrada);
    const inicial = projetar();
    expect(inicial).toEqual(projetarCronograma(entrada));
    (inicial.tarefas[0].start_date as Date).setFullYear(1999);
    expect(projetar()).toEqual(projetarCronograma(entrada));
    entrada.programacoes[0].equipe.integrantes[0].dataEntrada = "2026-12-03";
    entrada.programacoes[0].equipe.pessoasPrevistas = 3;
    expect(projetar()).toEqual(projetarCronograma(entrada));
    entrada.programacoes[0].dataFim = "2026-12-07";
    expect(projetar()).toEqual(projetarCronograma(entrada));
  });
  it("busca quente e atualização de outra programação preservam cobertura já calculada", () => {
    const entrada = cenario(); const preparar = criarPreparadorBaseCronograma();
    const calcular = vi.spyOn(datasGantt, "dataCivilParaGantt");
    try {
      const base = preparar(entrada);
      filtrarProjetarCronograma(base, entrada);
      expect(calcular).toHaveBeenCalledTimes(4);
      filtrarProjetarCronograma(base, { ...entrada, filtros: { termoBusca: "Aurora" } });
      expect(calcular).toHaveBeenCalledTimes(4);
      const novas = [...entrada.programacoes]; novas[0] = { ...novas[0], dataFim: "2026-12-07" };
      filtrarProjetarCronograma(preparar({ ...entrada, programacoes: novas }), entrada);
      expect(calcular).toHaveBeenCalledTimes(5);
    } finally { calcular.mockRestore(); }
  });
});

describe("projetarCronograma — interface interna", () => {
  it('classifica a prontidão pela etapa pós-obra, de forma coerente com os rótulos', () => {
    const entrada = cenario();
    entrada.obras[0] = { ...entrada.obras[0], status: 'Concluido', subStatusPosObra: 'Assistencia' };
    entrada.obras[1] = { ...entrada.obras[1], status: 'Concluido', subStatusPosObra: 'AssistenciaConcluida' };
    expect(projetarCronograma(entrada).tarefas.slice(0, 2).map(t => t.materialPronto)).toEqual([false, true]);
    expect(projetarCronograma({ ...entrada, filtros: { statusMaterial: 'pronto' } }).tarefas.map(t => t.id)).toEqual([2, 3]);
    expect(projetarCronograma({ ...entrada, filtros: { statusMaterial: 'pendente' } }).tarefas.map(t => t.id)).toEqual([1, 4]);
  });
  it('mantém assistência pós-obra vencida no filtro de atrasadas e exclui assistência concluída', () => {
    const entrada = cenario();
    entrada.obras[0] = { ...entrada.obras[0], status: 'Concluido', subStatusPosObra: 'Assistencia' };
    entrada.obras[2] = { ...entrada.obras[2], status: 'Concluido', subStatusPosObra: 'AssistenciaConcluida' };
    const resultado = projetarCronograma({ ...entrada, filtros: { apenasAtrasadas: true } });
    expect(resultado.tarefas.map(t => t.id)).toEqual([1, 4]);
  });
  it('oferece assistência pós-obra para programar e separa as etapas nos filtros', () => {
    const entrada = cenario();
    entrada.obras[0] = { ...entrada.obras[0], status: 'Concluido', subStatusPosObra: 'Assistencia' };
    entrada.obras[1] = { ...entrada.obras[1], status: 'Concluido', subStatusPosObra: 'AssistenciaConcluida' };
    const resultado = projetarCronograma(entrada);
    expect(resultado.obrasAptas.map(o => Number(o.id))).toEqual([301, 304]);
    expect(resultado.tarefas[0]).toMatchObject({ statusObra: 'Concluido', subStatusPosObra: 'Assistencia' });
    expect(resultado.tarefas[1]).toMatchObject({ statusObra: 'Concluido', subStatusPosObra: 'AssistenciaConcluida' });
    for (const [statusObra, ids] of [
      ['Assistencia', [1]], ['AssistenciaConcluida', [2]], ['Concluido', [3]],
    ] as const) {
      expect(projetarCronograma({ ...entrada, filtros: { statusObra } }).tarefas.map(t => t.id)).toEqual(ids);
    }
    entrada.obras[0] = { ...entrada.obras[0], quantidadePaineis: undefined };
    expect(projetarCronograma(entrada).obrasAptas.map(o => Number(o.id))).toEqual([304]);
  });
  const casos: [string, GanttFiltrosAvancados, number[]][] = [
    ["sem filtros", {}, [1, 2, 3, 4]],
    ["instalador", { instaladorId: 11 }, [1, 3]],
    ["início mínimo", { dataInicioDe: "2026-12-02" }, [2]],
    ["início máximo", { dataInicioAte: "2026-11-30" }, [3]],
    ["fim mínimo inclusivo", { dataFimDe: "2026-12-04" }, [1, 2]],
    ["fim máximo inclusivo", { dataFimAte: "2026-12-03" }, [3, 4]],
    ["prioridade zero", { prioridade: 0 }, [1]],
    ["busca por cliente com trim", { termoBusca: " AURORA " }, [1]],
    ["busca por obra", { termoBusca: "302" }, [2]],
    ["busca por programação", { termoBusca: "4" }, [4]],
    ["busca por categoria", { termoBusca: "comercial" }, [2]],
    ["busca por integrante", { termoBusca: "beto" }, [1]],
    ["categoria", { categoria: "Residencial" }, [1, 3]],
    ["status", { statusObra: "Concluido" }, [3]],
    ["responsável", { responsavel: " BRUNO " }, [1]],
    ["materiais prontos", { statusMaterial: "pronto" }, [1, 2, 3]],
    ["materiais pendentes inclusive sem metadados", { statusMaterial: "pendente" }, [4]],
    ["todos os materiais", { statusMaterial: "todos" }, [1, 2, 3, 4]],
    ["atrasadas exceto concluídas", { apenasAtrasadas: true }, [1, 4]],
  ];
  it.each(casos)("aplica %s preservando a ordem", (_nome, filtros, esperados) => {
    const resultado = projetarCronograma({ ...cenario(), filtros });
    expect(resultado.programacoesVisiveis.map(p => p.id)).toEqual(esperados);
    expect(resultado.tarefas.map(t => t.id)).toEqual(esperados);
  });

  it("combina filtros por interseção e conta prioridade zero como ativa", () => {
    const resultado = projetarCronograma({ ...cenario(), filtros: {
      categoria: "Residencial", prioridade: 0, statusMaterial: "pronto",
      apenasAtrasadas: true, dataFimAte: "2026-12-04", instaladorId: 11,
    } });
    expect(resultado.tarefas.map(t => t.id)).toEqual([1]);
    expect(resultado.totalFiltrosAtivos).toBe(6);
  });

  it("mantém a contagem de campos preenchidos, mesmo com busca só de espaços", () => {
    const resultado = projetarCronograma({ ...cenario(), filtros: {
      termoBusca: "  ", responsavel: " ", statusMaterial: "todos",
    } });
    expect(resultado.tarefas).toHaveLength(4);
    expect(resultado.totalFiltrosAtivos).toBe(2);
  });

  it("mantém janela, opções e obras aptas quando os filtros ocultam tudo", () => {
    const base = cenario();
    const completa = projetarCronograma(base);
    const vazia = projetarCronograma({ ...base, filtros: { termoBusca: "inexistente" } });
    expect(vazia.tarefas).toEqual([]);
    expect(vazia.janela).toEqual(completa.janela);
    expect(vazia.janela).toEqual({ inicio: "2026-08-01", fim: "2027-12-31" });
    expect(vazia.instaladoresDisponiveis).toEqual([
      { id: 11, nome: "Ana Silva" }, { id: 12, nome: "Beto" },
      { id: 13, nome: "Cris" }, { id: 14, nome: "Dora" },
    ]);
    expect(vazia.obrasAptas.map(o => o.id)).toEqual(["301", 302, 304]);
  });

  it("ignora filtros na apresentação e os reaplica no retorno à operação", () => {
    const entrada = { ...cenario(), filtros: { categoria: "Comercial" as const, instaladorId: 999 } };
    const display = projetarCronograma({ ...entrada, modoApresentacao: true });
    expect(display.tarefas.map(t => t.id)).toEqual([1, 2, 3, 4]);
    expect(display.totalFiltrosAtivos).toBe(2);
    expect(projetarCronograma(entrada).tarefas).toEqual([]);
  });

  it("usa hoje explícito e só considera atrasada após o término inclusivo", () => {
    const entrada = { ...cenario(), filtros: { apenasAtrasadas: true } };
    expect(projetarCronograma({ ...entrada, hojeCivil: "2026-12-03" }).tarefas).toEqual([]);
    expect(projetarCronograma({ ...entrada, hojeCivil: "2026-12-04" }).tarefas.map(t => t.id)).toEqual([4]);
  });

  it("preserva nomes, cobertura parcial, homologação e datas sem mutar as entradas", () => {
    const entrada = cenario();
    entrada.programacoes[0].equipe.integrantes[1].dataEntrada = "2026-12-02";
    const antes = structuredClone(entrada);
    const resultado = projetarCronograma({ ...entrada, homologacoesMap: { 301: { parecerAcesso: "Aprovado" } } });
    const tarefa = resultado.tarefas[0];
    expect(tarefa).toMatchObject({ text: "Casa Aurora", equipeRotulo: "2/2", pessoasFaltantes: 1,
      integrantesIds: [11, 12], integrantesNomes: ["Ana", "Beto"], duration: 4, duracaoDias: 4,
      materialPronto: true, homologacaoOk: true, paineis: 18 });
    expect(obterPeriodoCivilGantt(tarefa)).toEqual({ dataInicio: "2026-12-01", dataFim: "2026-12-04" });
    expect(resultado.tarefas[3]).toMatchObject({ text: "Obra 999", materialPronto: false, homologacaoOk: false });
    (tarefa.start_date as Date).setFullYear(2030);
    expect(entrada).toEqual(antes);
  });

  it("indexa IDs numéricos ou string e preserva a primeira ocorrência da obra", () => {
    const entrada = cenario();
    entrada.obras.push({ id: 301, clienteNome: "Duplicada", categoria: "Comercial" });
    const resultado = projetarCronograma({ ...entrada, filtros: { categoria: "Residencial" } });
    expect(resultado.tarefas[0].text).toBe("Casa Aurora");
    expect(resultado.tarefas.map(t => t.id)).toEqual([1, 3]);
  });

  it("trata carregamento sem dados e base vazia sem inventar janela", () => {
    const resultado = projetarCronograma({ hojeCivil: "2026-12-05" });
    expect(resultado).toEqual({ tarefas: [], programacoesVisiveis: [], janela: null,
      instaladoresDisponiveis: [], obrasAptas: [], totalFiltrosAtivos: 0,
      conflitos: [], totalConflitos: 0, obrasConflito: new Map() });
    expect(projetarCronograma({ hojeCivil: "2026-12-05", programacoes: null, obras: null })).toEqual(resultado);
  });
});

describe("projetarCronogramaPublico — interface pública", () => {
  it("projeta apenas campos públicos e converte fim inclusivo sem depender de dados privados", () => {
    const entrada = {
      id: 90, obraId: 301, dataInicio: "2026-12-04", dataFim: "2026-12-07", prioridade: 1,
      equipe: { pessoasPrevistas: 3, pessoasAlocadas: 2, pessoasFaltantes: 1, pessoaDia: 4 },
      clienteNome: "Privado", valorObra: 999,
    };
    const [tarefa] = projetarCronogramaPublico([entrada]);
    expect(tarefa).toEqual({ id: 90, obraId: 301, text: "Obra 301", nomeCliente: "Obra 301",
      nomeEquipe: "2/3 pessoas", start_date: expect.any(Date), end_date: expect.any(Date),
      dataFimInclusiva: "2026-12-07", duration: 2, duracaoDias: 2 });
    expect(obterPeriodoCivilGantt(tarefa)).toEqual({ dataInicio: "2026-12-04", dataFim: "2026-12-07" });
  });

  it.each(["0050-01-03", "9999-12-31"])("preserva o limite civil %s no fluxo público", data => {
    const p: ProgramacaoCompartilhada = { id: 1, obraId: 301, prioridade: 1, dataInicio: data, dataFim: data,
      equipe: { pessoasPrevistas: 1, pessoasAlocadas: 0, pessoasFaltantes: 1, pessoaDia: 0 } };
    const [tarefa] = projetarCronogramaPublico([p]);
    expect(obterPeriodoCivilGantt(tarefa)).toEqual({ dataInicio: data, dataFim: data });
  });

  it("não cria tarefas para resultado vazio ou indisponível", () => {
    expect(projetarCronogramaPublico()).toEqual([]);
    expect(projetarCronogramaPublico(null)).toEqual([]);
    expect(projetarCronogramaPublico([])).toEqual([]);
  });
});

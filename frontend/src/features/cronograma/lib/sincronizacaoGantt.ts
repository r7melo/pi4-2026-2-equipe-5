import type { GanttStatic, Task } from "dhtmlx-gantt";
import type { EstadoControladorGantt } from "./estadoControladorGantt";
import type { EstadoVisualGantt } from "./estadoVisualGantt";
import { ehLinhaProjeto } from "../types/gantt";
import { dataCivilValida } from "@/shared/lib/datas/civil";
import { dataCivilParaGantt, dataGanttParaCivil, dataJanelaParaGantt, dataGanttParaJanela, obterDatasInstanciaGantt } from "./datasGantt";
import { criarAtualizacaoParcialGantt } from './atualizacaoParcialGantt';

function calcularPosicaoDataCivil(gantt: GanttStatic, dataCivil: string): number | null {
  try {
    if (typeof gantt.posFromDate !== "function") {
      return null;
    }
    const dataGantt = dataJanelaParaGantt(dataCivil);
    const state = typeof gantt.getState === "function" ? gantt.getState() : null;
    if (state?.min_date && dataGantt < state.min_date) {
      return 0;
    }
    if (state?.max_date && dataGantt > state.max_date) {
      const posMax = gantt.posFromDate(state.max_date);
      return typeof posMax === "number" && !isNaN(posMax) ? Math.max(0, posMax) : null;
    }
    const rawPos = gantt.posFromDate(dataGantt);
    if (typeof rawPos !== "number" || isNaN(rawPos)) {
      return null;
    }
    return Math.max(0, rawPos);
  } catch {
    return null;
  }
}


export function registrarScrollOperacao(
  gantt: GanttStatic,
  estado: EstadoVisualGantt,
  x: number,
  y: number,
  salvarEstado?: (estado: EstadoVisualGantt) => void
): void {
  estado.scrollOperacao = { x, y };
  try {
    if (typeof gantt.dateFromPos === "function") {
      const d = gantt.dateFromPos(x);
      if (d instanceof Date && !isNaN(d.getTime())) {
        estado.dataCivilVisivel = dataGanttParaJanela(d);
        estado.instanteVisivelOperacao = d.getTime();
      }
    }
  } catch {
    // Mantém data civil visível anterior
  }
  salvarEstado?.(estado);
}

export function criarSincronizacaoGantt(gantt: GanttStatic, container: HTMLElement, controle: EstadoControladorGantt, aposSincronizar?: () => void) {
  type DatasSalvas = { inicio: string | number; fim: string | number; inclusivo?: string; inicioMs: number; fimMs: number };
  let datasPorTarefa = new Map<string | number, DatasSalvas>();
  const parcial = criarAtualizacaoParcialGantt(gantt);
  const posicionarOperacao = (alvo: Date, y: number, alinharColuna = false, forcarRender = false) => {
    const unidade = gantt.config.scales.at(-1)?.unit ?? "day";
    const data = alinharColuna
      ? unidade === "month" ? gantt.date.month_start(new Date(alvo))
      : unidade === "week" ? gantt.date.week_start(new Date(alvo))
      : gantt.date.day_start(new Date(alvo))
      : new Date(alvo);
    // Espaço à direita permite alinhar a coluna mesmo quando hoje sucede todas as obras.
    const colunas = Math.ceil((container?.clientWidth ?? 1600) / Math.max(1, gantt.config.min_column_width)) + 2;
    const fimNecessario = gantt.date.add(data, colunas, unidade);
    const limiteInterno = new Date(2000, 11, 31);
    limiteInterno.setFullYear(10001);
    const fim = fimNecessario > limiteInterno ? limiteInterno : fimNecessario;
    let mudouJanela = false;
    if (!gantt.config.start_date || data < gantt.config.start_date) {
      gantt.config.start_date = gantt.date.month_start(new Date(data));
      mudouJanela = true;
    }
    if (!gantt.config.end_date || fim > gantt.config.end_date) {
      gantt.config.end_date = fim;
      mudouJanela = true;
    }
    if (mudouJanela || forcarRender) gantt.render();
    const x = gantt.posFromDate(data);
    if (Number.isFinite(x)) gantt.scrollTo(Math.max(0, x), y);
    const atual = gantt.getScrollState();
    controle.posicaoOperacao = gantt.dateFromPos(atual.x);
    const estado = controle.obterEstadoVisual?.();
    if (estado) registrarScrollOperacao(gantt, estado, atual.x, atual.y, controle.salvarEstadoVisual);
  };

  const sincronizarDados = (tarefasAtuais = controle.tarefas, renderizar = false) => {
    if (!controle.inicializado) return;
    if (controle.gesto || controle.interacao || controle.interacaoVertical || gantt.getState().drag_id != null) {
      controle.sincronizacaoPendente = true;
      return;
    }
    const scrollStateAntes = gantt.getScrollState();
    const estadoVisualAntes = controle.obterEstadoVisual?.();
    const posicaoOperacaoAntes = estadoVisualAntes?.instanteVisivelOperacao !== undefined
      ? new Date(estadoVisualAntes.instanteVisivelOperacao)
      : estadoVisualAntes?.dataCivilVisivel
      ? dataJanelaParaGantt(estadoVisualAntes.dataCivilVisivel)
      : controle.posicaoOperacao;

    const openStates = new Map<string | number, boolean>();
    if (estadoVisualAntes?.arvore) {
      for (const [id, aberto] of Object.entries(estadoVisualAntes.arvore)) {
        openStates.set(id, aberto);
      }
    }
    gantt.eachTask((t: { id: string | number; type?: string; open?: boolean }) => {
      if (ehLinhaProjeto(t)) {
        openStates.set(t.id, Boolean((t as unknown as { $open?: boolean }).$open ?? t.open));
      }
    });

    const proximasDatas = new Map<string | number, DatasSalvas>();
    const dados: Task[] = tarefasAtuais.map((tarefa) => {
      const inicio = tarefa.start_date instanceof Date ? tarefa.start_date.getTime() : tarefa.start_date;
      const fim = tarefa.end_date instanceof Date ? tarefa.end_date.getTime() : tarefa.end_date;
      let salva = datasPorTarefa.get(tarefa.id);
      if (!salva || salva.inicio !== inicio || salva.fim !== fim || salva.inclusivo !== tarefa.dataFimInclusiva) {
        const datas = obterDatasInstanciaGantt(tarefa);
        salva = { inicio, fim, inclusivo: tarefa.dataFimInclusiva, inicioMs: datas.start_date.getTime(), fimMs: datas.end_date.getTime() };
      }
      proximasDatas.set(tarefa.id, salva);
      const datas = { start_date: new Date(salva.inicioMs), end_date: new Date(salva.fimMs) };

      const ehProjeto = ehLinhaProjeto(tarefa);
      const abertoSalvo = ehProjeto ? openStates.get(tarefa.id) : undefined;
      const estaAberto = abertoSalvo !== undefined ? abertoSalvo : (tarefa.open ?? true);

      return {
        ...tarefa,
        ...datas,
        ...(ehProjeto ? { open: estaAberto } : {}),
      };
    });
    datasPorTarefa = proximasDatas;

    let menorInicioAtual: string | null = null;
    for (const tarefa of tarefasAtuais) {
      if (ehLinhaProjeto(tarefa)) {
        continue;
      }
      const isoInicio =
        tarefa.start_date instanceof Date
          ? dataGanttParaCivil(tarefa.start_date)
          : String(tarefa.start_date);
      if (dataCivilValida(isoInicio)) {
        if (menorInicioAtual === null || isoInicio < menorInicioAtual) {
          menorInicioAtual = isoInicio;
        }
      }
    }

    const estaEmDisplay = controle.modoAtivo;
    const ehPrimeiraSincronizacao = controle.primeiraSincronizacao;
    controle.primeiraSincronizacao = false;
    const ultimoMenorConhecido = estadoVisualAntes?.ultimoMenorInicio ?? controle.ultimoMenorInicio;

    controle.mutacaoInterna = true;
    try {
      const atualizouParcial = parcial.tentarAtualizar(dados, renderizar && controle.modo !== "operacao");
      if (!atualizouParcial) {
        parcial.registrar(dados);
        gantt.batchUpdate(() => {
          gantt.clearAll();
          gantt.parse({ data: dados });
          openStates.forEach((isOpen, id) => {
            if (gantt.isTaskExists(id)) {
              if (isOpen) gantt.open(id);
              else gantt.close(id);
            }
          });
        });
      }

      if (controle.modo === "operacao" && controle.hojeCivil) {
        const alvo = posicaoOperacaoAntes ?? dataCivilParaGantt(controle.hojeCivil);
        posicionarOperacao(alvo, estadoVisualAntes?.scrollOperacao.y ?? scrollStateAntes.y, !posicaoOperacaoAntes, atualizouParcial && renderizar);
      } else if (estaEmDisplay) {
        if (ehPrimeiraSincronizacao) {
          const dataAlvoCivil = estadoVisualAntes?.dataCivilVisivel ?? menorInicioAtual;
          const posAlvo = dataAlvoCivil ? calcularPosicaoDataCivil(gantt, dataAlvoCivil) : null;
          const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.y : scrollStateAntes.y;
          if (posAlvo !== null) {
            gantt.scrollTo(posAlvo, yAlvo);
          } else {
            gantt.scrollTo(0, yAlvo);
          }
          const posAposFoco = gantt.getScrollState();
          if (estadoVisualAntes) {
            estadoVisualAntes.scrollDisplay = { x: posAposFoco.x, y: posAposFoco.y };
            controle.salvarEstadoVisual?.(estadoVisualAntes);
          }
        } else {
          const xAlvo = estadoVisualAntes ? estadoVisualAntes.scrollDisplay.x : scrollStateAntes.x;
          const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollDisplay.y : scrollStateAntes.y;
          gantt.scrollTo(xAlvo, yAlvo);
          if (estadoVisualAntes) {
            const posApos = gantt.getScrollState();
            estadoVisualAntes.scrollDisplay = { x: posApos.x, y: posApos.y };
            controle.salvarEstadoVisual?.(estadoVisualAntes);
          }
        }
      } else {
        if (ehPrimeiraSincronizacao) {
          if (
            ultimoMenorConhecido !== null &&
            menorInicioAtual !== null &&
            menorInicioAtual !== ultimoMenorConhecido
          ) {
            controle.ultimoMenorInicio = menorInicioAtual;
            if (estadoVisualAntes) {
              estadoVisualAntes.ultimoMenorInicio = menorInicioAtual;
            }
            gantt.showDate(dataCivilParaGantt(menorInicioAtual));
            const posAposFoco = gantt.getScrollState();
            const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.y : scrollStateAntes.y;
            gantt.scrollTo(posAposFoco.x, yAlvo);
            if (estadoVisualAntes) {
              registrarScrollOperacao(gantt, estadoVisualAntes, posAposFoco.x, yAlvo, controle.salvarEstadoVisual);
            }
          } else if (estadoVisualAntes && estadoVisualAntes.ultimoMenorInicio !== null) {
            const xAlvo = estadoVisualAntes.scrollOperacao.x;
            const yAlvo = estadoVisualAntes.scrollOperacao.y;
            gantt.scrollTo(xAlvo, yAlvo);
          } else {
            controle.ultimoMenorInicio = menorInicioAtual;
            if (estadoVisualAntes) {
              estadoVisualAntes.ultimoMenorInicio = menorInicioAtual;
            }
            if (menorInicioAtual !== null) {
              gantt.showDate(dataCivilParaGantt(menorInicioAtual));
              const posAposFoco = gantt.getScrollState();
              const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.y : scrollStateAntes.y;
              gantt.scrollTo(posAposFoco.x, yAlvo);
              if (estadoVisualAntes) {
                registrarScrollOperacao(gantt, estadoVisualAntes, posAposFoco.x, yAlvo, controle.salvarEstadoVisual);
              }
            } else {
              gantt.scrollTo(scrollStateAntes.x, scrollStateAntes.y);
            }
          }
        } else {
          // Também foca na primeira carga real se a montagem inicial sincronizou lista vazia (ex.: equipes ainda carregando).
          if (
            menorInicioAtual !== null &&
            menorInicioAtual !== ultimoMenorConhecido
          ) {
            controle.ultimoMenorInicio = menorInicioAtual;
            if (estadoVisualAntes) {
              estadoVisualAntes.ultimoMenorInicio = menorInicioAtual;
            }
            gantt.showDate(dataCivilParaGantt(menorInicioAtual));
            const posAposFoco = gantt.getScrollState();
            const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.y : scrollStateAntes.y;
            gantt.scrollTo(posAposFoco.x, yAlvo);
            if (estadoVisualAntes) {
              registrarScrollOperacao(gantt, estadoVisualAntes, posAposFoco.x, yAlvo, controle.salvarEstadoVisual);
            }
          } else {
            const xAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.x : scrollStateAntes.x;
            const yAlvo = estadoVisualAntes ? estadoVisualAntes.scrollOperacao.y : scrollStateAntes.y;
            gantt.scrollTo(xAlvo, yAlvo);
            if (estadoVisualAntes) {
              registrarScrollOperacao(gantt, estadoVisualAntes, xAlvo, yAlvo, controle.salvarEstadoVisual);
            }
          }
        }
      }
    } finally {
      controle.mutacaoInterna = false;
    }

    controle.sincronizacaoPendente = false;
    aposSincronizar?.();
  };

  return { posicionarOperacao, sincronizarDados };
}

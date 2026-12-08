import type { GanttStatic } from "dhtmlx-gantt";
import type { PropriedadesGantt } from "../types/controladorGantt";
import { criarEstadoControlador } from "./estadoControladorGantt";
import { criarSincronizacaoGantt } from "./sincronizacaoGantt";
import { registrarEventosControladorGantt } from "./eventosControladorGantt";
import { capturarSnapshotGantt, restaurarSnapshotGantt } from "./snapshotGantt";
import { configurarDhtmlxBase, aplicarConfiguracaoZoom } from "./ganttConfiguracao";
import { configurarTemplatesGantt } from "./ganttTemplates";
import { registrarCosturaQa } from "./costuraQa";
import { ehLinhaProjeto, type GanttTask } from "../types/gantt";
import {
  dataCivilParaGantt, dataJanelaParaGantt,
  fimJanelaParaGanttExclusivo, obterPeriodoCivilGantt,
} from "./datasGantt";

export interface ControladorGantt {
  atualizar(props: PropriedadesGantt): void;
  destruir(): void;
}

/**
 * Uma instância pertence a uma única montagem. Atualizações usam dados autoritativos;
 * gestos preservam seu epoch e adiam o parse. Destruir libera eventos e restaura o singleton.
 */
export function criarControladorGantt(
  container: HTMLElement,
  propsIniciais: PropriedadesGantt,
  gantt: GanttStatic,
  notificarErro: (mensagem: string) => void,
): ControladorGantt {
  const controle = criarEstadoControlador(propsIniciais);
  const snapshot = capturarSnapshotGantt(gantt);
  const { posicionarOperacao, sincronizarDados } = criarSincronizacaoGantt(gantt, container, controle);
  configurarDhtmlxBase(gantt, {
    mostrarGrade: controle.mostrarGrade,
    temOnSelectTask: () => Boolean(controle.onSelectTask),
  });
  configurarTemplatesGantt(gantt, () => controle.hojeCivil);
  gantt.config.drag_move = controle.canDrag;
  gantt.config.drag_resize = false;
  gantt.config.order_branch = controle.canDrag;
  gantt.config.drag_progress = false;
  gantt.config.drag_links = false;
  if (controle.janelaDatas) {
    gantt.config.start_date = dataJanelaParaGantt(controle.janelaDatas.inicio);
    gantt.config.end_date = fimJanelaParaGanttExclusivo(controle.janelaDatas.fim);
  }
  gantt.init(container);
  controle.inicializado = true;
  const limparEventos = registrarEventosControladorGantt(gantt, container, controle, sincronizarDados, notificarErro);
  let limparQa: (() => void) | undefined;
  let anterior: PropriedadesGantt | undefined;
  function atualizar(props: PropriedadesGantt): void {
    if (!controle.inicializado) return;
    const primeiraAtualizacao = anterior === undefined;
    const {
      tarefas, canDrag, janelaDatas, epochInteracao = 0, nivelZoom,
      hojeCivil, focarData, mostrarGrade = true,
    } = props;
    Object.assign(controle, {
      tarefas, canDrag, janelaDatas, epochInteracao, hojeCivil, mostrarGrade,
      modo: props.modo ?? "publico",
      modoAtivo: props.modo === "apresentacao",
      onReorder: props.onReorder,
      onSelectTask: props.onSelectTask,
      obterEstadoVisual: props.obterEstadoVisual,
      salvarEstadoVisual: props.salvarEstadoVisual,
    });
    const interacao = controle.interacao ?? controle.gesto;
    if (interacao && (!canDrag || interacao.epoch !== epochInteracao)) {
      interacao.invalidada = true;
      controle.sincronizacaoPendente = true;
    }
    const vertical = controle.interacaoVertical;
    if (vertical && (!canDrag || vertical.epoch !== epochInteracao)) {
      vertical.invalidada = true;
      controle.sincronizacaoPendente = true;
    }
    gantt.config.drag_move = canDrag;
    gantt.config.drag_resize = false;
    gantt.config.order_branch = canDrag;

    // Eventos de render internos não devem sobrescrever a posição salva pelo usuário.
    controle.mutacaoInterna = true;
    try {
      if (primeiraAtualizacao || anterior?.mostrarGrade !== props.mostrarGrade) {
        gantt.config.show_grid = mostrarGrade;
        gantt.render();
      }
      if (janelaDatas && (primeiraAtualizacao ||
          anterior?.janelaDatas?.inicio !== janelaDatas.inicio || anterior?.janelaDatas?.fim !== janelaDatas.fim)) {
        const posicao = controle.posicaoOperacao;
        const scroll = gantt.getScrollState();
        gantt.config.start_date = dataJanelaParaGantt(janelaDatas.inicio);
        gantt.config.end_date = fimJanelaParaGanttExclusivo(janelaDatas.fim);
        gantt.render();
        if (controle.modo === "operacao" && posicao) posicionarOperacao(posicao, scroll.y);
        else gantt.scrollTo(scroll.x, scroll.y);
      }
      if (primeiraAtualizacao || anterior?.nivelZoom !== nivelZoom) {
        const posicao = controle.posicaoOperacao;
        const scroll = gantt.getScrollState();
        aplicarConfiguracaoZoom(gantt, nivelZoom, () => controle.hojeCivil);
        gantt.render();
        if (controle.modo === "operacao" && posicao) posicionarOperacao(posicao, scroll.y);
      }
      if (focarData && (primeiraAtualizacao || anterior?.focarData !== focarData)) {
        if (controle.modo !== "operacao") gantt.showDate(focarData);
        else {
          const visual = controle.obterEstadoVisual?.();
          if (visual?.ultimoFocoSolicitado !== focarData) {
            if (visual) {
              visual.ultimoFocoSolicitado = focarData;
              controle.salvarEstadoVisual?.(visual);
            }
            posicionarOperacao(focarData, gantt.getScrollState().y, true);
          }
        }
      }
      if (hojeCivil && (primeiraAtualizacao || anterior?.hojeCivil !== hojeCivil)) {
        const posicao = controle.posicaoOperacao;
        const scroll = gantt.getScrollState();
        gantt.render();
        if (controle.modo === "operacao" && posicao) posicionarOperacao(posicao, scroll.y);
      }
    } finally {
      controle.mutacaoInterna = false;
    }

    if (primeiraAtualizacao || anterior?.tarefas !== tarefas) sincronizarDados(tarefas);
    if (
      props.focarTarefa &&
      props.focarTarefa !== anterior?.focarTarefa &&
      gantt.isTaskExists(props.focarTarefa.id)
    ) {
      gantt.showTask(props.focarTarefa.id);
      gantt.selectTask(props.focarTarefa.id);
    }
    if (primeiraAtualizacao || Boolean(anterior?.janelaDatas) !== Boolean(janelaDatas)) {
      limparQa?.();
      limparQa = janelaDatas ? registrarCosturaQa({
        lerJanela() {
          const atual = controle.janelaDatas;
          if (!atual) throw new Error("Janela de datas não disponível no Gantt operacional.");
          return { inicio: atual.inicio, fim: atual.fim };
        },
        mostrarData: (iso) => gantt.showDate(dataCivilParaGantt(iso)),
        lerTarefa(id) {
          if (!gantt.isTaskExists(id)) return null;
          const task = gantt.getTask(id) as unknown as GanttTask;
          if (ehLinhaProjeto(task)) return null;
          try { return obterPeriodoCivilGantt({ start_date: task.start_date, end_date: task.end_date }); }
          catch { return null; }
        },
      }) : undefined;
    }
    anterior = props;
  }

  atualizar(propsIniciais);
  return {
    atualizar,
    destruir() {
      if (!controle.inicializado) return;
      limparQa?.();
      limparEventos();
      restaurarSnapshotGantt(gantt, snapshot);
      controle.inicializado = false;
    },
  };
}

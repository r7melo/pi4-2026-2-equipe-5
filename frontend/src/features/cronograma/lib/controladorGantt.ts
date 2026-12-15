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
  let focoPendente: PropriedadesGantt["focarTarefa"];
  let focoAplicado: PropriedadesGantt["focarTarefa"];
  let atualizando = false;
  function aplicarFoco() {
    if (atualizando || !controle.inicializado || !focoPendente || focoPendente === focoAplicado || controle.gesto || controle.interacao || controle.interacaoVertical || !gantt.isTaskExists(focoPendente.id)) return;
    gantt.showTask(focoPendente.id);
    gantt.selectTask(focoPendente.id);
    focoAplicado = focoPendente;
  }
  const { posicionarOperacao, sincronizarDados } = criarSincronizacaoGantt(gantt, container, controle, aplicarFoco);
  configurarDhtmlxBase(gantt, {
    mostrarGrade: controle.mostrarGrade,
    temOnSelectTask: () => Boolean(controle.onSelectTask),
  });
  configurarTemplatesGantt(gantt, () => controle.hojeCivil);
  gantt.config.drag_move = controle.canDrag;
  gantt.config.drag_resize = false;
  // O fornecedor instala o arraste vertical apenas no init. Os eventos abaixo
  // conferem canDrag a cada gesto, inclusive durante consultas e escritas.
  gantt.config.order_branch = true;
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

    focoPendente = props.focarTarefa;
    if (!focoPendente) focoAplicado = undefined;
    const dadosMudaram = primeiraAtualizacao || anterior?.tarefas !== tarefas;
    const parseNesteCiclo = dadosMudaram && !controle.gesto && !controle.interacao && !controle.interacaoVertical && gantt.getState().drag_id == null;
    const scrollAntes = gantt.getScrollState();
    const posicaoAntes = controle.posicaoOperacao;
    let precisaRender = false;

    // Eventos de render internos não devem sobrescrever a posição salva pelo usuário.
    controle.mutacaoInterna = true;
    try {
      if (primeiraAtualizacao || anterior?.mostrarGrade !== props.mostrarGrade) {
        gantt.config.show_grid = mostrarGrade;
        precisaRender = true;
      }
      if (janelaDatas && (primeiraAtualizacao ||
          anterior?.janelaDatas?.inicio !== janelaDatas.inicio || anterior?.janelaDatas?.fim !== janelaDatas.fim)) {
        gantt.config.start_date = dataJanelaParaGantt(janelaDatas.inicio);
        gantt.config.end_date = fimJanelaParaGanttExclusivo(janelaDatas.fim);
        precisaRender = true;
      }
      if (primeiraAtualizacao || anterior?.nivelZoom !== nivelZoom) {
        aplicarConfiguracaoZoom(gantt, nivelZoom, () => controle.hojeCivil);
        precisaRender = true;
      }
      if (hojeCivil && (primeiraAtualizacao || anterior?.hojeCivil !== hojeCivil)) precisaRender = true;
      if (precisaRender && !parseNesteCiclo) {
        gantt.render();
        if (controle.modo === "operacao" && posicaoAntes) posicionarOperacao(posicaoAntes, scrollAntes.y);
        else gantt.scrollTo(scrollAntes.x, scrollAntes.y);
      }
    } finally {
      controle.mutacaoInterna = false;
    }

    atualizando = true;
    try {
      if (dadosMudaram) sincronizarDados(tarefas, precisaRender);
      controle.mutacaoInterna = true;
      try {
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
      } finally { controle.mutacaoInterna = false; }
    } finally { atualizando = false; }

    aplicarFoco();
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

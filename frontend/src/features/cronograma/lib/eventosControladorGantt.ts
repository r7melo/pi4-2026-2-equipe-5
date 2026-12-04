import type { GanttStatic } from "dhtmlx-gantt";
import type { EstadoControladorGantt } from "./estadoControladorGantt";
import { registrarScrollOperacao } from "./sincronizacaoGantt";
import { ehLinhaProjeto, CLASSE_BOTAO_ALOCACAO, CLASSE_BOTAO_EQUIPE, obterSeletorBotaoEquipe, type GanttTask } from "../types/gantt";
import { arredondarDataGanttCivil, dataCivilParaGantt, dataGanttParaJanela, fimCivilParaGanttExclusivo, obterPeriodoCivilGantt } from "./datasGantt";
import { diasUteisCivis, proximoDiaUtilCivil, dataFimDiasUteisCivil } from "@/shared/lib/datas/civil";
import { calcularNovaDataPorPosicaoVertical, type ItemOrdemVertical } from "./reordenacaoVerticalGantt";

export function registrarEventosControladorGantt(
  gantt: GanttStatic,
  container: HTMLElement,
  controle: EstadoControladorGantt,
  sincronizarDados: () => void,
  notificarErro: (mensagem: string) => void,
): () => void {
  const obterEstadoOrigem = controle.obterEstadoVisual;
  const salvarEstadoOrigem = controle.salvarEstadoVisual;
  const esconderTooltipDhtmlx = () => {
    try {
      (gantt as unknown as { ext?: { tooltips?: { tooltip?: { hide?: () => void } } } })
        .ext?.tooltips?.tooltip?.hide?.();
    } catch {
      // Silencia exceções
    }
    document.querySelectorAll(".gantt_tooltip").forEach((el) => {
      (el as HTMLElement).style.display = "none";
    });
  };

  const listenersController = new AbortController();
  const containerEl = container;
  containerEl?.addEventListener("mouseleave", esconderTooltipDhtmlx, {
    signal: listenersController.signal,
  });

  const mouseMoveEventId = gantt.attachEvent("onMouseMove", (id) => {
    if (!id) {
      esconderTooltipDhtmlx();
    }
    return true;
  });

  const scrollEventId = gantt.attachEvent("onGanttScroll", () => {
    esconderTooltipDhtmlx();
    if (controle.mutacaoInterna) return true;
    const estado = controle.obterEstadoVisual?.();
    if (estado && !controle.gesto?.invalidada && !controle.interacao?.invalidada) {
      const atual = gantt.getScrollState();
      if (controle.modo === "operacao") controle.posicaoOperacao = gantt.dateFromPos(atual.x);
      if (controle.modoAtivo) {
        estado.scrollDisplay = { x: atual.x, y: atual.y };
      } else {
        registrarScrollOperacao(gantt, estado, atual.x, atual.y);
      }
      controle.salvarEstadoVisual?.(estado);
    }
    return true;
  });

  const taskOpenedEventId = gantt.attachEvent("onTaskOpened", (id) => {
    const idStr = String(id);
    if (idStr.startsWith("equipe-") || (gantt.isTaskExists(id) && ehLinhaProjeto(gantt.getTask(id)))) {
      const estado = controle.obterEstadoVisual?.();
      if (estado) {
        estado.arvore[idStr] = true;
        controle.salvarEstadoVisual?.(estado);
      }
    }
    return true;
  });

  const taskClosedEventId = gantt.attachEvent("onTaskClosed", (id) => {
    const idStr = String(id);
    if (idStr.startsWith("equipe-") || (gantt.isTaskExists(id) && ehLinhaProjeto(gantt.getTask(id)))) {
      const estado = controle.obterEstadoVisual?.();
      if (estado) {
        estado.arvore[idStr] = false;
        controle.salvarEstadoVisual?.(estado);
      }
    }
    return true;
  });

  const handleDocumentMouseMove = (e: MouseEvent) => {
    const tooltipEl = document.querySelector<HTMLElement>(".gantt_tooltip");
    if (!tooltipEl || tooltipEl.style.display === "none") return;

    const target = e.target as Element | null;
    const estaSobreBarra = Boolean(target?.closest?.(".gantt_task_line"));
    if (!estaSobreBarra) {
      esconderTooltipDhtmlx();
    }
  };

  const handleWindowMouseOut = (e: MouseEvent) => {
    if (!e.relatedTarget) {
      esconderTooltipDhtmlx();
    }
  };

  document.addEventListener("mousemove", handleDocumentMouseMove, {
    passive: true,
    signal: listenersController.signal,
  });
  window.addEventListener("mouseout", handleWindowMouseOut, {
    passive: true,
    signal: listenersController.signal,
  });

  let frameFim: number | null = null;
  let frameResize: number | null = null;
  let frameFoco: number | null = null;
  let ultimaLargura = containerEl?.getBoundingClientRect().width ?? 0;
  let ultimaAltura = containerEl?.getBoundingClientRect().height ?? 0;

  const suprimirClique = () => {
    controle.dragEmAndamento = true;
    if (controle.timerClique !== null) clearTimeout(controle.timerClique);
    controle.timerClique = setTimeout(() => {
      controle.dragEmAndamento = false;
      controle.timerClique = null;
    }, 150);
  };

  const agendarFim = () => {
    if (frameFim !== null) return;
    frameFim = requestAnimationFrame(() => {
      frameFim = null;
      if (!controle.inicializado || gantt.getState().drag_id != null) return;
      const invalidada = controle.interacao?.invalidada || controle.gesto?.invalidada || controle.interacaoVertical?.invalidada;
      controle.interacao = null;
      controle.gesto = null;
      if (controle.interacaoVertical?.invalidada) controle.interacaoVertical = null;
      if (invalidada) { controle.sincronizacaoPendente = true; suprimirClique(); }
      if (controle.sincronizacaoPendente) sincronizarDados();
    });
  };

  const iniciarGesto = (evento: Event) => {
    if (controle.gesto || !controle.canDrag) return;
    if (evento instanceof MouseEvent && evento.button !== 0) return;
    const alvo = evento.target;
    if (!(alvo instanceof Element) || !alvo.closest(".gantt_task_line")) return;
    const id = gantt.locate(evento);
    if (!gantt.isTaskExists(id)) return;
    const task = gantt.getTask(id) as unknown as GanttTask;
    if (ehLinhaProjeto(task) || String(id).startsWith("equipe-")) return;
    controle.gesto = { id, epoch: controle.epochInteracao, invalidada: false };
  };

  const finalizarCancelamento = () => {
    if (!controle.gesto && !controle.interacao && !controle.interacaoVertical && gantt.getState().drag_id == null) return;
    if (controle.gesto) controle.gesto.invalidada = true;
    if (controle.interacao) controle.interacao.invalidada = true;
    if (controle.interacaoVertical) controle.interacaoVertical.invalidada = true;
    controle.sincronizacaoPendente = true;
    const toqueAtivo = document.body.classList.contains("gantt_touch_active");
    document.body.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    if (toqueAtivo && containerEl) {
      const fimToque = Object.assign(new Event("touchend", { bubbles: true }), { touches: [] });
      containerEl.dispatchEvent(fimToque);
    }
    agendarFim();
  };

  const handleMouseUp = (evento: MouseEvent) => {
    if (!controle.gesto && !controle.interacao) return;
    if (!(evento.target instanceof Node) || !document.body.contains(evento.target)) {
      finalizarCancelamento();
    } else {
      agendarFim();
    }
  };
  const handlePointerUp = (evento: PointerEvent) => {
    if (evento.pointerType !== "mouse") agendarFim();
  };

  const handleGradeClick = (evento: MouseEvent) => {
    const alvo = evento.target;
    if (!(alvo instanceof Element)) return;
    const botao = alvo.closest<HTMLButtonElement>(
      `.${CLASSE_BOTAO_ALOCACAO}, .${CLASSE_BOTAO_EQUIPE}`
    );
    if (!botao) return;

    if (
      controle.dragEmAndamento ||
      controle.interacao?.invalidada ||
      controle.gesto?.invalidada
    ) {
      return;
    }

    const taskId = botao.getAttribute("data-task-id");
    if (!taskId || !gantt.isTaskExists(taskId)) return;

    esconderTooltipDhtmlx();

    const task = gantt.getTask(taskId) as unknown as GanttTask;
    if (botao.classList.contains(CLASSE_BOTAO_EQUIPE)) {
      const estaAberto = Boolean(
        (task as unknown as { $open?: boolean }).$open ?? task.open
      );
      if (estaAberto) {
        gantt.close(taskId);
      } else {
        gantt.open(taskId);
      }
      if (frameFoco !== null) cancelAnimationFrame(frameFoco);
      frameFoco = requestAnimationFrame(() => {
        frameFoco = null;
        if (!controle.inicializado || !containerEl) return;
        const novoBotao = containerEl.querySelector<HTMLButtonElement>(
          obterSeletorBotaoEquipe(taskId)
        );
        if (novoBotao && document.activeElement !== novoBotao) {
          novoBotao.focus();
        }
      });
    } else if (botao.classList.contains(CLASSE_BOTAO_ALOCACAO)) {
      if (controle.onSelectTask) {
        controle.onSelectTask(Number(taskId));
      }
    }
  };

  containerEl?.addEventListener("click", handleGradeClick, { signal: listenersController.signal });
  containerEl?.addEventListener("pointerdown", iniciarGesto, { capture: true, signal: listenersController.signal });
  containerEl?.addEventListener("mousedown", iniciarGesto, { capture: true, signal: listenersController.signal });
  containerEl?.addEventListener("touchstart", iniciarGesto, { capture: true, signal: listenersController.signal });
  window.addEventListener("mouseup", handleMouseUp, { capture: true, signal: listenersController.signal });
  window.addEventListener("pointerup", handlePointerUp, { capture: true, signal: listenersController.signal });
  window.addEventListener("touchend", agendarFim, { capture: true, signal: listenersController.signal });
  window.addEventListener("pointercancel", finalizarCancelamento, { capture: true, signal: listenersController.signal });
  window.addEventListener("touchcancel", finalizarCancelamento, { capture: true, signal: listenersController.signal });
  window.addEventListener("blur", finalizarCancelamento, { signal: listenersController.signal });

  const resizeObserver = new ResizeObserver(([entrada]) => {
    if (
      !entrada ||
      (entrada.contentRect.width === ultimaLargura &&
        entrada.contentRect.height === ultimaAltura)
    ) return;
    ultimaLargura = entrada.contentRect.width;
    ultimaAltura = entrada.contentRect.height;
    if (frameResize !== null) cancelAnimationFrame(frameResize);
    frameResize = requestAnimationFrame(() => {
      frameResize = null;
      if (!controle.inicializado) return;
      const scroll = gantt.getScrollState();
      gantt.setSizes();
      gantt.scrollTo(scroll.x, scroll.y);
    });
  });
  if (containerEl) resizeObserver.observe(containerEl);

  // Guard onBeforeTaskDrag: bloqueia arraste de linhas de equipe e captura tarefa autoritativa
  const beforeDragEventId = gantt.attachEvent("onBeforeTaskDrag", (id, mode) => {
    if (!controle.canDrag || mode !== "move" || !gantt.isTaskExists(id)) return false;
    const task = gantt.getTask(id) as unknown as GanttTask;
    if (ehLinhaProjeto(task)) return false;
    const gesto = controle.gesto;
    if (!gesto || gesto.invalidada || gesto.epoch !== controle.epochInteracao ||
        String(gesto.id) !== String(id)) return false;

    const tarefaAutoritativa = controle.tarefas.find((t) => String(t.id) === String(id));
    if (!tarefaAutoritativa || ehLinhaProjeto(tarefaAutoritativa)) {
      gesto.invalidada = true;
      return false;
    }

    const { dataInicio: inicio, dataFim: fimInclusivo } = obterPeriodoCivilGantt(tarefaAutoritativa);

    const duracao = diasUteisCivis(inicio, fimInclusivo);
    if (duracao <= 0) {
      gesto.invalidada = true;
      return false;
    }

    gesto.modo = mode;
    gesto.inicioOriginalCivil = inicio;
    gesto.fimOriginalCivil = fimInclusivo;
    gesto.duracaoUteisOriginal = duracao;
    gesto.candidatoCivil = inicio;
    controle.interacao = gesto;
    return true;
  });

  const taskDragEventId = gantt.attachEvent("onTaskDrag", (id, mode, task) => {
    if (mode !== "move") return;
    const gesto = controle.interacao ?? controle.gesto;
    if (
      !gesto ||
      gesto.invalidada ||
      gesto.epoch !== controle.epochInteracao ||
      String(gesto.id) !== String(id)
    ) {
      return;
    }
    try {
      if (!(task.start_date instanceof Date) || !gesto.duracaoUteisOriginal) {
        throw new RangeError("Candidato de arraste inválido.");
      }
      const candidato = arredondarDataGanttCivil(task.start_date);
      const inicio = proximoDiaUtilCivil(candidato);
      dataFimDiasUteisCivil(inicio, gesto.duracaoUteisOriginal);
      gesto.candidatoCivil = candidato;
    } catch {
      // A biblioteca renderiza esta cópia logo após o callback. Restaurá-la
      // impede que templates recebam datas fora do domínio público.
      gesto.candidatoCivil = undefined;
      if (gesto.inicioOriginalCivil && gesto.fimOriginalCivil) {
        task.start_date = dataCivilParaGantt(gesto.inicioOriginalCivil);
        task.end_date = fimCivilParaGanttExclusivo(gesto.fimOriginalCivil);
        task.dataFimInclusiva = gesto.fimOriginalCivil;
      }
    }
  });

  const beforeChangedEventId = gantt.attachEvent("onBeforeTaskChanged", (id, mode, _tarefaOriginal) => {
    const interacao = controle.interacao;
    const taskAtual = gantt.isTaskExists(id) ? (gantt.getTask(id) as unknown as GanttTask) : null;
    const ehGrupo = ehLinhaProjeto(taskAtual) || String(id).startsWith("equipe-");
    const duracaoOriginal = interacao?.duracaoUteisOriginal;

    const permitido =
      controle.canDrag &&
      interacao !== null &&
      !interacao.invalidada &&
      interacao.epoch === controle.epochInteracao &&
      String(interacao.id) === String(id) &&
      mode === "move" &&
      !ehGrupo &&
      taskAtual !== null &&
      duracaoOriginal !== undefined &&
      duracaoOriginal > 0;

    if (!permitido || !interacao || !taskAtual || !duracaoOriginal) {
      if (interacao) interacao.invalidada = true;
      controle.sincronizacaoPendente = true;
      agendarFim();
      return false;
    }

    try {
      const candidatoBruto = interacao.candidatoCivil;
      if (!candidatoBruto) throw new RangeError("Candidato de arraste inválido.");
      const novoInicio = proximoDiaUtilCivil(candidatoBruto);
      const novoFimInclusivo = dataFimDiasUteisCivil(novoInicio, duracaoOriginal);
      const inicioGantt = dataCivilParaGantt(novoInicio);
      const fimGantt = fimCivilParaGanttExclusivo(novoFimInclusivo);

      taskAtual.start_date = inicioGantt;
      taskAtual.end_date = fimGantt;
      taskAtual.dataFimInclusiva = novoFimInclusivo;
      taskAtual.duracaoDias = duracaoOriginal;
      interacao.inicioAceitoCivil = novoInicio;
      interacao.fimAceitoCivil = novoFimInclusivo;
      agendarFim();
      return true;
    } catch {
      interacao.invalidada = true;
      controle.sincronizacaoPendente = true;
      agendarFim();
      notificarErro("Essa data não permite manter a duração da alocação. Escolha outra data.");
      return false;
    }
  });

  // Reordenação vertical na grade: suprime clique acidental e recalcula dataInicio em cascata ao soltar
  const rowDragStartEventId = gantt.attachEvent("onRowDragStart", (id) => {
    if (!controle.canDrag || !gantt.isTaskExists(id)) return false;
    const task = gantt.getTask(id) as unknown as GanttTask;
    if (ehLinhaProjeto(task)) return false;
    controle.interacaoVertical = { id, epoch: controle.epochInteracao, invalidada: false };
    suprimirClique();
    return true;
  });

  const rowDragMoveEventId = gantt.attachEvent("onBeforeRowDragMove", (id, parent) => {
    if (!controle.canDrag || !gantt.isTaskExists(id)) return false;
    const vertical = controle.interacaoVertical;
    if (!vertical || vertical.invalidada || vertical.epoch !== controle.epochInteracao ||
        String(vertical.id) !== String(id)) return false;
    const task = gantt.getTask(id) as unknown as GanttTask;
    if (ehLinhaProjeto(task)) return false;
    return String(parent) === String(gantt.getParent(id));
  });

  const rowDragEndEventId = gantt.attachEvent("onRowDragEnd", (id) => {
    suprimirClique();
    const vertical = controle.interacaoVertical;
    controle.interacaoVertical = null;
    if (!controle.canDrag || !gantt.isTaskExists(id) || !vertical || vertical.invalidada ||
        vertical.epoch !== controle.epochInteracao || String(vertical.id) !== String(id)) {
      controle.sincronizacaoPendente = true;
      sincronizarDados();
      return;
    }
    const parentId = gantt.getParent(id);
    const filhosIds = gantt.getChildren(parentId);
    const mapaAutoritativo = new Map(
      controle.tarefas.map((t) => [String(t.id), t])
    );

    const itensOrdenados: ItemOrdemVertical[] = [];
    for (const filhoId of filhosIds) {
      const refTask = mapaAutoritativo.get(String(filhoId));
      if (!refTask || ehLinhaProjeto(refTask)) continue;
      const { dataInicio, dataFim } = obterPeriodoCivilGantt(refTask);

      itensOrdenados.push({
        id: Number(filhoId),
        dataInicio,
        dataFim,
        integrantesIds: refTask.integrantesIds,
      });
    }

    const novaDataInicio = calcularNovaDataPorPosicaoVertical(
      itensOrdenados,
      Number(id)
    );
    const itemOriginal = itensOrdenados.find((i) => i.id === Number(id));

    if (novaDataInicio && itemOriginal && novaDataInicio !== itemOriginal.dataInicio) {
      controle.onReorder?.(Number(id), novaDataInicio);
    } else {
      controle.sincronizacaoPendente = true;
      sincronizarDados();
    }
  });

  const dragEventId = gantt.attachEvent("onAfterTaskDrag", (id, _mode) => {
    const interacao = controle.interacao;
    if (
      !controle.canDrag ||
      !interacao ||
      interacao.invalidada ||
      interacao.epoch !== controle.epochInteracao ||
      String(interacao.id) !== String(id) ||
      !gantt.isTaskExists(id)
    ) {
      controle.sincronizacaoPendente = true;
      agendarFim();
      return;
    }
    suprimirClique();

    const inicioAceito = interacao.inicioAceitoCivil;
    const fimAceito = interacao.fimAceitoCivil;
    if (!inicioAceito || !fimAceito) {
      controle.sincronizacaoPendente = true;
      agendarFim();
      return;
    }

    gantt.refreshTask(id);

    if (inicioAceito !== interacao.inicioOriginalCivil) {
      controle.onReorder?.(Number(id), inicioAceito);
    }
    agendarFim();
  });

  // Guard onTaskClick com alternância segura de expansão para nós de projeto
  const clickEventId = gantt.attachEvent("onTaskClick", (id, e) => {
    if (controle.dragEmAndamento || controle.interacao?.invalidada || controle.gesto?.invalidada) {
      return true;
    }
    esconderTooltipDhtmlx();

    if (!id || !gantt.isTaskExists(id)) return true;

    const target = e?.target as HTMLElement | null;
    if (target?.closest?.(`.${CLASSE_BOTAO_ALOCACAO}, .${CLASSE_BOTAO_EQUIPE}`)) {
      return false;
    }

    const task = gantt.getTask(id) as unknown as GanttTask;
    if (ehLinhaProjeto(task)) {
      if (!target?.closest?.(".gantt_tree_icon")) {
        const estaAberto = Boolean(
          (task as unknown as { $open?: boolean }).$open ?? task.open
        );
        if (estaAberto) {
          gantt.close(id);
        } else {
          gantt.open(id);
        }
      }
      return false; // Não dispara onSelectTask para linha da equipe
    }

    if (id && controle.onSelectTask) {
      controle.onSelectTask(Number(id));
    }
    return true;
  });

  return () => {
    finalizarCancelamento();
    listenersController.abort();
    resizeObserver.disconnect();
    if (frameFim !== null) cancelAnimationFrame(frameFim);
    if (frameResize !== null) cancelAnimationFrame(frameResize);
    if (frameFoco !== null) cancelAnimationFrame(frameFoco);
    if (controle.timerClique !== null) clearTimeout(controle.timerClique);
    controle.timerClique = null;
    esconderTooltipDhtmlx();
    document.querySelectorAll(".gantt_tooltip").forEach((el) => el.remove());
    const estadoFinal = obterEstadoOrigem?.();
    const salvarAtual = controle.salvarEstadoVisual;
    if (estadoFinal && salvarEstadoOrigem && salvarAtual === salvarEstadoOrigem) {
      gantt.eachTask((t: { id: string | number; type?: string; open?: boolean }) => {
        if (ehLinhaProjeto(t)) {
          estadoFinal.arvore[String(t.id)] = Boolean(
            (t as unknown as { $open?: boolean }).$open ?? t.open
          );
        }
      });
      const scrollFinal = gantt.getScrollState();
      if (controle.modoAtivo) {
        estadoFinal.scrollDisplay = { x: scrollFinal.x, y: scrollFinal.y };
      } else if (!controle.interacao?.invalidada) {
        estadoFinal.scrollOperacao = { x: scrollFinal.x, y: scrollFinal.y };
        try {
          if (typeof gantt.dateFromPos === "function") {
            const d = gantt.dateFromPos(scrollFinal.x);
            if (d instanceof Date && !isNaN(d.getTime())) {
              estadoFinal.dataCivilVisivel = dataGanttParaJanela(d);
              estadoFinal.instanteVisivelOperacao = d.getTime();
            }
          }
        } catch {
          // Preserva dataCivilVisivel anterior
        }
      }
      salvarEstadoOrigem(estadoFinal);
    }
    controle.dragEmAndamento = false;
    controle.gesto = null;
    controle.interacao = null;
    controle.interacaoVertical = null;
    controle.sincronizacaoPendente = false;
    controle.ultimoMenorInicio = null;
    controle.primeiraSincronizacao = true;
    gantt.detachEvent(scrollEventId);
    gantt.detachEvent(taskOpenedEventId);
    gantt.detachEvent(taskClosedEventId);
    gantt.detachEvent(mouseMoveEventId);
    gantt.detachEvent(beforeDragEventId);
    gantt.detachEvent(taskDragEventId);
    gantt.detachEvent(beforeChangedEventId);
    gantt.detachEvent(rowDragStartEventId);
    gantt.detachEvent(rowDragMoveEventId);
    gantt.detachEvent(rowDragEndEventId);
    gantt.detachEvent(dragEventId);
    gantt.detachEvent(clickEventId);
    controle.mutacaoInterna = true;
    try {
      gantt.clearAll();
    } finally {
      controle.mutacaoInterna = false;
    }
  };
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GanttStatic } from "dhtmlx-gantt";
import { criarControladorGantt, type ControladorGantt } from "./controladorGantt";
import type { PropriedadesGantt } from "../types/controladorGantt";
import type { GanttTask } from "../types/gantt";
import { dataCivilParaGantt, obterPeriodoCivilGantt } from "./datasGantt";
import { criarEstadoVisualInicial } from "./estadoVisualGantt";

// O adapter simula apenas o protocolo DHTMLX. Regras, gestos e cleanup são os de produção.
class ElementoEmMemoria extends EventTarget {
  clientWidth = 800;
  classList = { contains: () => false };
  closest(seletor: string) { return seletor === ".gantt_task_line" ? this : null; }
  getBoundingClientRect() { return { width: 800, height: 400 }; }
  querySelector() { return null; }
  contains() { return true; }
}
class MouseEmMemoria extends Event { button = 0; }
type CallbackEvento = (...args: unknown[]) => unknown;

function criarGanttEmMemoria() {
  const eventos = new Map<string, { nome: string; callback: CallbackEvento }>();
  const tarefas = new Map<string, GanttTask>();
  let ordem: (string | number)[] = [];
  let scroll = { x: 0, y: 0 };
  let sequencia = 0;
  const origem = dataCivilParaGantt("2026-12-01").getTime();
  const emitir = (nome: string, ...args: unknown[]) => {
    let resultado: unknown;
    for (const evento of eventos.values()) {
      if (evento.nome === nome) resultado = evento.callback(...args);
    }
    return resultado;
  };
  const instancia = {
    config: { row_height: 47, scales: [{ unit: "day" }], min_column_width: 44 },
    templates: { task_text: () => "template anterior" },
    locale: { labels: { sentinel: "anterior" } },
    i18n: { setLocale: vi.fn() },
    plugins: vi.fn(), init: vi.fn(), render: vi.fn(), setSizes: vi.fn(),
    refreshTask: vi.fn(),
    attachEvent(nome: string, callback: CallbackEvento) {
      const id = String(++sequencia);
      eventos.set(id, { nome, callback });
      return id;
    },
    detachEvent(id: string) { eventos.delete(id); },
    getState: () => ({ drag_id: null }),
    getScrollState: () => ({ ...scroll }),
    scrollTo(x: number, y: number) { scroll = { x, y }; emitir("onGanttScroll"); },
    posFromDate: (data: Date) => (data.getTime() - origem) / 86400000 * 44,
    dateFromPos: (x: number) => new Date(origem + x / 44 * 86400000),
    showDate(data: Date) { scroll.x = instancia.posFromDate(data); },
    date: {
      day_start: (data: Date) => new Date(data.getFullYear(), data.getMonth(), data.getDate()),
      month_start: (data: Date) => new Date(data.getFullYear(), data.getMonth(), 1),
      week_start: (data: Date) => data,
      add(data: Date, quantidade: number, unidade: string) {
        const copia = new Date(data);
        if (unidade === "month") copia.setMonth(copia.getMonth() + quantidade);
        else copia.setDate(copia.getDate() + quantidade * (unidade === "week" ? 7 : 1));
        return copia;
      },
    },
    clearAll: vi.fn(() => { tarefas.clear(); ordem = []; }),
    parse: vi.fn(({ data }: { data: GanttTask[] }) => {
      for (const tarefa of data) tarefas.set(String(tarefa.id), structuredClone(tarefa));
      ordem = data.map((tarefa) => tarefa.id);
    }),
    eachTask(callback: (tarefa: GanttTask) => void) { tarefas.forEach(callback); },
    isTaskExists: (id: string | number) => tarefas.has(String(id)),
    getTask(id: string | number) {
      const tarefa = tarefas.get(String(id));
      if (!tarefa) throw new Error(`Tarefa ausente: ${id}`);
      return tarefa;
    },
    getParent(id: string | number) { return instancia.getTask(id).parent ?? 0; },
    getChildren(parent: string | number) {
      return ordem.filter((id) => String(instancia.getParent(id)) === String(parent));
    },
    locate: () => "1",
    open(id: string | number) { instancia.getTask(id).open = true; emitir("onTaskOpened", id); },
    close(id: string | number) { instancia.getTask(id).open = false; emitir("onTaskClosed", id); },
  };
  return {
    instancia, emitir, eventos,
    reordenar: (ids: number[]) => { ordem = ids; },
    // Única conversão: o fake expõe o subconjunto do fornecedor usado pelo controlador.
    adapter: instancia as unknown as GanttStatic,
  };
}

const tarefasBase: GanttTask[] = [
  { id: 1, text: "Obra A", start_date: "2026-12-01", end_date: "2026-12-04", dataFimInclusiva: "2026-12-03", integrantesIds: [10] },
  { id: 2, text: "Obra B", start_date: "2026-12-08", end_date: "2026-12-11", dataFimInclusiva: "2026-12-10", integrantesIds: [10] },
];

describe("controladorGantt pela interface pública", () => {
  let fake: ReturnType<typeof criarGanttEmMemoria>;
  let container: ElementoEmMemoria;
  let janela: EventTarget;
  let frames: Map<number, FrameRequestCallback>;
  let props: PropriedadesGantt;
  const ativos: ControladorGantt[] = [];
  function montar() {
    const controlador = criarControladorGantt(container as unknown as HTMLElement, props, fake.adapter, vi.fn());
    ativos.push(controlador);
    return controlador;
  }
  function finalizarFrames() {
    const pendentes = [...frames.values()];
    frames.clear();
    for (const callback of pendentes) callback(0);
  }
  function iniciarHorizontal() {
    container.dispatchEvent(new MouseEmMemoria("mousedown"));
    expect(fake.emitir("onBeforeTaskDrag", 1, "move")).toBe(true);
  }
  function candidato(data: string) {
    const tarefa = fake.instancia.getTask(1);
    tarefa.start_date = dataCivilParaGantt(data);
    fake.emitir("onTaskDrag", 1, "move", tarefa);
  }

  beforeEach(() => {
    fake = criarGanttEmMemoria();
    container = new ElementoEmMemoria();
    janela = new EventTarget();
    frames = new Map();
    let proximoFrame = 0;
    vi.stubGlobal("window", janela);
    vi.stubGlobal("document", Object.assign(new EventTarget(), {
      body: new ElementoEmMemoria(), querySelectorAll: () => [], querySelector: () => null,
    }));
    vi.stubGlobal("Element", ElementoEmMemoria);
    vi.stubGlobal("Node", ElementoEmMemoria);
    vi.stubGlobal("MouseEvent", MouseEmMemoria);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frames.set(++proximoFrame, callback);
      return proximoFrame;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    props = { tarefas: structuredClone(tarefasBase), canDrag: true, nivelZoom: "day", epochInteracao: 1, onReorder: vi.fn() };
  });
  afterEach(() => {
    for (const controlador of ativos.splice(0)) controlador.destruir();
    vi.unstubAllGlobals();
  });

  it("encaixa o arraste no próximo dia útil e mantém a duração inclusiva", () => {
    montar();
    iniciarHorizontal();
    candidato("2026-12-05"); // sábado
    expect(fake.emitir("onBeforeTaskChanged", 1, "move")).toBe(true);
    fake.emitir("onAfterTaskDrag", 1, "move");
    finalizarFrames();
    expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(1, "2026-12-07");
    expect(obterPeriodoCivilGantt(fake.instancia.getTask(1))).toEqual({ dataInicio: "2026-12-07", dataFim: "2026-12-09" });
    expect(props.tarefas).toEqual(tarefasBase);
  });

  it.each(["epoch", "permissao"])("cancela arraste horizontal por mudança de %s e restaura dados", (motivo) => {
    const controlador = montar();
    iniciarHorizontal();
    candidato("2026-12-07");
    controlador.atualizar({ ...props, ...(motivo === "epoch" ? { epochInteracao: 2 } : { canDrag: false }) });
    expect(fake.emitir("onBeforeTaskChanged", 1, "move")).toBe(false);
    fake.emitir("onAfterTaskDrag", 1, "move");
    finalizarFrames();
    expect(props.onReorder).not.toHaveBeenCalled();
    expect(obterPeriodoCivilGantt(fake.instancia.getTask(1)).dataInicio).toBe("2026-12-01");
  });

  it("adia o parse até terminar o gesto e usa os dados autoritativos mais recentes", () => {
    const controlador = montar();
    iniciarHorizontal();
    const quantidadeAntes = fake.instancia.parse.mock.calls.length;
    const novas = props.tarefas.map((t) => ({ ...t, text: "Atualizada" }));
    controlador.atualizar({ ...props, tarefas: novas });
    expect(fake.instancia.parse).toHaveBeenCalledTimes(quantidadeAntes);
    janela.dispatchEvent(new Event("blur"));
    finalizarFrames();
    expect(fake.instancia.getTask(1).text).toBe("Atualizada");
    expect(props.onReorder).not.toHaveBeenCalled();
  });

  it("reordena verticalmente para o início da vizinha e impede reparenting", () => {
    montar();
    expect(fake.emitir("onRowDragStart", 2)).toBe(true);
    expect(fake.emitir("onBeforeRowDragMove", 2, "outra-equipe")).toBe(false);
    fake.reordenar([2, 1]);
    fake.emitir("onRowDragEnd", 2);
    expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(2, "2026-12-01");
  });

  it("reordena após a vizinha da mesma equipe no próximo dia útil", () => {
    montar();
    fake.emitir("onRowDragStart", 2);
    fake.emitir("onRowDragEnd", 2);
    expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(2, "2026-12-04");
  });

  it("invalida também o gesto vertical quando muda o epoch", () => {
    const controlador = montar();
    fake.emitir("onRowDragStart", 2);
    fake.reordenar([2, 1]);
    controlador.atualizar({ ...props, epochInteracao: 2 });
    fake.emitir("onRowDragEnd", 2);
    expect(props.onReorder).not.toHaveBeenCalled();
    expect(fake.instancia.getChildren(0)).toEqual([1, 2]);
  });

  it("atualiza callbacks sem reinstalar eventos e respeita modo somente leitura", () => {
    const controlador = montar();
    const ids = [...fake.eventos.keys()];
    const selecionar = vi.fn();
    controlador.atualizar({ ...props, canDrag: false, onSelectTask: selecionar });
    fake.emitir("onTaskClick", 1, {});
    expect(selecionar).toHaveBeenCalledExactlyOnceWith(1);
    expect(fake.emitir("onBeforeTaskDrag", 1, "move")).toBe(false);
    expect(fake.emitir("onRowDragStart", 1)).toBe(false);
    expect([...fake.eventos.keys()]).toEqual(ids);
  });

  it("preserva árvore e scroll ao sincronizar e restaura configuração e templates ao destruir", () => {
    const visual = criarEstadoVisualInicial();
    props = { ...props, obterEstadoVisual: () => visual, salvarEstadoVisual: vi.fn(), tarefas: [
      { ...tarefasBase[0], id: "equipe-1", type: "project", open: true },
      ...props.tarefas,
    ] };
    const configAntes = structuredClone(fake.instancia.config);
    const templateAntes = fake.instancia.templates.task_text;
    const localeAntes = structuredClone(fake.instancia.locale);
    const controlador = montar();
    fake.instancia.close("equipe-1");
    fake.instancia.scrollTo(132, 70);
    controlador.atualizar({ ...props, nivelZoom: "month", mostrarGrade: false, tarefas: [...props.tarefas] });
    expect(fake.instancia.getTask("equipe-1").open).toBe(false);
    expect(fake.instancia.getScrollState()).toEqual({ x: 132, y: 70 });
    controlador.destruir();
    expect(fake.instancia.config).toEqual(configAntes);
    expect(fake.instancia.templates.task_text).toBe(templateAntes);
    expect(fake.instancia.locale).toEqual(localeAntes);
    expect(fake.eventos.size).toBe(0);
  });

  it("destruir é idempotente, cancela frames e permite nova montagem sem callbacks antigos", () => {
    const controlador = montar();
    iniciarHorizontal();
    janela.dispatchEvent(new Event("blur"));
    controlador.destruir();
    expect(frames.size).toBe(0);
    const renders = fake.instancia.render.mock.calls.length;
    controlador.destruir();
    controlador.atualizar(props);
    expect(fake.instancia.render).toHaveBeenCalledTimes(renders);
    montar();
    iniciarHorizontal();
    candidato("2026-12-07");
    fake.emitir("onBeforeTaskChanged", 1, "move");
    fake.emitir("onAfterTaskDrag", 1, "move");
    finalizarFrames();
    expect(props.onReorder).toHaveBeenCalledExactlyOnceWith(1, "2026-12-07");
  });
});

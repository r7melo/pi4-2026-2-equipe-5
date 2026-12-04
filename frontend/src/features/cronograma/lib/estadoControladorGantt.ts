import type { PropriedadesGantt } from "../types/controladorGantt";

interface InteracaoGantt {
  id: string | number;
  epoch: number;
  invalidada: boolean;
  modo?: string;
  inicioOriginalCivil?: string;
  fimOriginalCivil?: string;
  duracaoUteisOriginal?: number;
  candidatoCivil?: string;
  inicioAceitoCivil?: string;
  fimAceitoCivil?: string;
}

export interface EstadoControladorGantt {
  onReorder: PropriedadesGantt["onReorder"];
  onSelectTask: PropriedadesGantt["onSelectTask"];
  canDrag: boolean;
  mostrarGrade: boolean;
  janelaDatas: PropriedadesGantt["janelaDatas"];
  modo: NonNullable<PropriedadesGantt["modo"]>;
  modoAtivo: boolean;
  hojeCivil: PropriedadesGantt["hojeCivil"];
  posicaoOperacao: Date | null;
  obterEstadoVisual: PropriedadesGantt["obterEstadoVisual"];
  salvarEstadoVisual: PropriedadesGantt["salvarEstadoVisual"];
  inicializado: boolean;
  dragEmAndamento: boolean;
  tarefas: PropriedadesGantt["tarefas"];
  epochInteracao: number;
  interacao: InteracaoGantt | null;
  gesto: InteracaoGantt | null;
  interacaoVertical: InteracaoGantt | null;
  ultimoMenorInicio: string | null;
  sincronizacaoPendente: boolean;
  timerClique: ReturnType<typeof setTimeout> | null;
  primeiraSincronizacao: boolean;
  mutacaoInterna: boolean;
}

export function criarEstadoControlador(props: PropriedadesGantt): EstadoControladorGantt {
  const {
    onReorder, onSelectTask, canDrag, mostrarGrade = true, janelaDatas,
    modo = "publico", hojeCivil, obterEstadoVisual, salvarEstadoVisual,
    tarefas, epochInteracao = 0,
  } = props;
  return {
    onReorder,
    onSelectTask,
    canDrag,
    mostrarGrade,
    janelaDatas,
    modo,
    modoAtivo: modo === "apresentacao",
    hojeCivil,
    posicaoOperacao: null,
    obterEstadoVisual,
    salvarEstadoVisual,
    inicializado: false,
    dragEmAndamento: false,
    tarefas,
    epochInteracao,
    interacao: null,
    gesto: null,
    interacaoVertical: null,
    ultimoMenorInicio: null,
    sincronizacaoPendente: false,
    timerClique: null,
    primeiraSincronizacao: true,
    mutacaoInterna: false,
  };
}

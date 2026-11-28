/** Contratos HTTP neutros usados pelo cronograma e pelo transporte mock. */
export interface PeriodoCompartilhado {
  dataInicio: string;
  dataFim: string;
}

export interface FiltrosCronogramaCompartilhado {
  dataInicio?: string;
  dataFim?: string;
}

export interface LinkCronogramaCompartilhado {
  token: string;
  url: string;
  expiraEm: string;
}

/** Equipe temporal sem integrantes (rota 43 não expõe usuários). */
export interface EquipeCompartilhada {
  pessoasPrevistas: number;
  pessoasAlocadas: number;
  pessoasFaltantes: number;
  pessoaDia: number;
}

export interface ProgramacaoCompartilhada extends PeriodoCompartilhado {
  id: number;
  obraId: number;
  /** Formato anterior (equipe fixa), ainda usado pelo mock. */
  equipeId?: number;
  equipe?: EquipeCompartilhada;
  prioridade: number;
  duracaoEstimadaDias?: number;
}

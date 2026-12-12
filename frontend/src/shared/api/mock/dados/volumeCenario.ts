/** Altere os volumes aqui. A mudança vale para um cenário novo ou restaurado. */
export interface VolumeCenario {
  obras: number;
  clientes: number;
  usuarios: number;
  produtos: number;
}

export const VOLUME_CENARIO: Readonly<VolumeCenario> = {
  obras: 200,
  clientes: 20,
  usuarios: 20,
  produtos: 200,
};

export const INICIO_HISTORICO_CENARIO = "2025-01-01";

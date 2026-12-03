/** Rota #34 do Contrato de API (07-api.md) — GET /api/obras/{id}/dre (RF-20) */
export interface DREObra {
  obraId: number;
  valorObra: number;
  custoMateriais?: number;
  custoMaoObra: number;
  custoInsumos: number;
  custoTotal: number;
  resultado: number;
  margemContribuicao?: number;
  margemPercentual?: number;
  obraConcluida?: boolean;
  precificacaoCompleta?: boolean;
  observacoes?: string;
}

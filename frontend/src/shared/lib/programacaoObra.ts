import type { SubStatusPosObra } from '@/shared/constants/kanbanStatus';

/** Condições da obra exigidas pela API para criar uma programação. */
export function obraAptaParaProgramar(obra: {
  status?: string;
  subStatusPosObra?: SubStatusPosObra | null;
  quantidadePaineis?: number | null;
}): boolean {
  const apta = obra.status === 'Separado' || obra.status === 'EmAndamento' || obra.status === 'Assistencia' ||
    (obra.status === 'Concluido' && obra.subStatusPosObra === 'Assistencia');
  return apta && (obra.quantidadePaineis ?? 0) > 0;
}

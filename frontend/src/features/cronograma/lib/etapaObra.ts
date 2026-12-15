import type { SubStatusPosObra } from '@/shared/constants/kanbanStatus';

/** Etapa exibida no cronograma, preservando o status original da API. */
export function etapaObraCronograma(obra: { status?: string; subStatusPosObra?: SubStatusPosObra | null } | undefined): string | undefined {
  return obra?.status === 'Concluido' ? obra.subStatusPosObra ?? obra.status : obra?.status;
}

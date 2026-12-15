/**
 * Predicado de prontidão logística de materiais (RF-08, G-03).
 * Avalia se o status da obra indica que os materiais estão prontos
 * para a execução dos serviços de instalação da equipe.
 *
 * @param status Etapa operacional da obra, incluindo o pós-obra.
 * @returns true para separado, em andamento, concluído ou assistência concluída.
 */
export function materialEstaPronto(status: string | null | undefined): boolean {
  return status === "Separado" || status === "EmAndamento" || status === "Concluido" || status === "AssistenciaConcluida";
}

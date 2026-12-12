import type { QueryClient } from "@tanstack/react-query";

export async function invalidarConsultasObras(cliente: QueryClient) {
  // Uma notificação pode chegar durante a primeira página, antes de existir cache.
  await cliente.cancelQueries({ queryKey: ["obras"] });
  await cliente.invalidateQueries({ queryKey: ["obras"] });
}

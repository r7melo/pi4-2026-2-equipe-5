/** Permite pintar progresso e processar entrada entre lotes de trabalho. */
export async function cederAoNavegador(): Promise<void> {
  const agendador = (globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (agendador?.yield) await agendador.yield();
  else await new Promise<void>(resolve => setTimeout(resolve, 0));
}

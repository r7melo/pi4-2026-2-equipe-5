/** O envelope da API contém o motivo; falhas de rede mantêm a mensagem padrão. */
export function motivoRejeicaoKanban(erro: unknown): string | undefined {
  if (!erro || typeof erro !== 'object' || !('response' in erro)) return;
  const resposta = erro.response;
  if (!resposta || typeof resposta !== 'object' || !('data' in resposta)) return;
  const dados = resposta.data;
  if (!dados || typeof dados !== 'object' || !('error' in dados)) return;
  const envelope = dados.error;
  if (!envelope || typeof envelope !== 'object' || !('message' in envelope)) return;
  return typeof envelope.message === 'string' ? envelope.message.trim() || undefined : undefined;
}

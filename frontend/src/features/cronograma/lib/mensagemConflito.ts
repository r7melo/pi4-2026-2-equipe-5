import type { QueryClient } from "@tanstack/react-query";
import type { ListaObras } from "@/shared/types/obras";

/** Traduz a referência numérica da mensagem atual da API usando a listagem já carregada. */
export function mensagemCronograma(erro: unknown, cliente: QueryClient, padrao: string): string {
  const falha = erro as {
    message?: string;
    response?: { status?: number; data?: { message?: string; error?: { code?: string; message?: string } } };
  } | null;
  const resposta = falha?.response;
  const mensagem = resposta?.data?.error?.message || resposta?.data?.message || falha?.message || padrao;
  if (resposta?.status !== 409 || resposta.data?.error?.code !== "SCHEDULE_CONFLICT") return mensagem;

  const nomes = new Map<number, string>();
  for (const [, lista] of cliente.getQueriesData<ListaObras>({ queryKey: ["obras"] })) {
    for (const obra of lista?.itens ?? []) {
      const nome = obra.nome?.trim() || obra.clienteNome?.trim();
      if (nome) nomes.set(obra.id, nome);
    }
  }
  return mensagem.replace(/\b(obra)\s+(\d+)\b/gi, (referencia, prefixo: string, id: string) => {
    const nome = nomes.get(Number(id));
    return nome ? `${prefixo} "${nome}"` : referencia;
  });
}

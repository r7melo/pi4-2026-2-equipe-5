import type { QueryClient } from "@tanstack/react-query";
import type { ListaObras } from "@/shared/types/obras";
import type { ResumoObraConflito } from "@/shared/lib/conflitosCronograma";

/** Lê o resumo mínimo (nome e status) das obras já presentes no cache do QueryClient. */
export function lerObrasResumoDoCache(cliente: QueryClient): Map<number, ResumoObraConflito> {
  const mapa = new Map<number, ResumoObraConflito>();
  for (const [, lista] of cliente.getQueriesData<ListaObras>({ queryKey: ["obras"] })) {
    for (const obra of lista?.itens ?? []) {
      const nome = obra.nome?.trim() || obra.clienteNome?.trim();
      mapa.set(obra.id, { nome, status: obra.status });
    }
  }
  return mapa;
}

/** Traduz a referência numérica da mensagem atual da API usando a listagem já carregada. */
export function mensagemCronograma(erro: unknown, cliente: QueryClient, padrao: string): string {
  const falha = erro as {
    message?: string;
    response?: { status?: number; data?: { message?: string; error?: { code?: string; message?: string } } };
  } | null;
  const resposta = falha?.response;
  const mensagem = resposta?.data?.error?.message || resposta?.data?.message || falha?.message || padrao;
  if (resposta?.status !== 409 || resposta.data?.error?.code !== "SCHEDULE_CONFLICT") return mensagem;

  const obras = lerObrasResumoDoCache(cliente);
  return mensagem.replace(/\b(obra)\s+(\d+)\b/gi, (referencia, prefixo: string, id: string) => {
    const nome = obras.get(Number(id))?.nome;
    return nome ? `${prefixo} "${nome}"` : referencia;
  });
}

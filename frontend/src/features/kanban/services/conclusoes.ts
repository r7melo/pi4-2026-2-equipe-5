import { api } from "@/shared/api/api";
import { exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { extrairConclusao } from "../lib/conclusaoObra";

interface Trabalho { iniciar: () => void; }
/** Única fila do serviço, inclusive quando a rota ou a geração é substituída. */
let emVoo = 0;
const fila: Trabalho[] = [];
function drenar() {
  while (fila.length) {
    if (emVoo >= 4) break;
    fila.shift()!.iniciar();
  }
}
function ler(url: string, sessao: number, signal: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const cancelar = () => {
      const indice = fila.indexOf(trabalho);
      if (indice !== -1) fila.splice(indice, 1);
      signal.removeEventListener("abort", cancelar);
      reject(new DOMException("Leitura cancelada", "AbortError"));
    };
    const trabalho: Trabalho = { iniciar: () => {
      signal.removeEventListener("abort", cancelar);
      if (signal.aborted) { cancelar(); return; }
      try { exigirSessaoOperacional(sessao); } catch (erro) { reject(erro instanceof Error ? erro : new Error("Sessão indisponível", { cause: erro })); return; }
      emVoo++;
      void api.get<unknown>(url, { sessao403: sessao, politica401: "sessao", signal, timeout: 15000 })
        .then(resposta => { exigirSessaoOperacional(sessao); signal.throwIfAborted(); resolve(resposta.data); })
        .catch(reject)
        .finally(() => { emVoo--; drenar(); });
    } };
    if (signal.aborted) { cancelar(); return; }
    signal.addEventListener("abort", cancelar, { once: true });
    fila.push(trabalho);
    drenar();
  });
}
export async function consultarConclusao(obraId: number, sessao: number, signal: AbortSignal) {
  const detalhe = await ler(`/obras/${obraId}`, sessao, signal);
  signal.throwIfAborted();
  exigirSessaoOperacional(sessao);
  const historico = await ler(`/obras/${obraId}/historico`, sessao, signal);
  return extrairConclusao(obraId, detalhe, historico);
}

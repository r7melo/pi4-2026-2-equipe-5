import { prepararCenario, type PedidoCenario } from "./prepararCenario";

export async function prepararCenarioSemBloquear(pedido: PedidoCenario): Promise<ReturnType<typeof prepararCenario>> {
  if (typeof Worker === "undefined") return prepararCenario(pedido);
  const worker = new Worker(new URL("./prepararCenario.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<{ resultado?: ReturnType<typeof prepararCenario>; erro?: string }>) => {
        if (data.resultado) resolve(data.resultado); else reject(new Error(data.erro ?? "Falha ao preparar demonstração."));
      };
      worker.onerror = () => reject(new Error("Não foi possível preparar a demonstração."));
      worker.postMessage(pedido);
    });
  } finally { worker.terminate(); }
}

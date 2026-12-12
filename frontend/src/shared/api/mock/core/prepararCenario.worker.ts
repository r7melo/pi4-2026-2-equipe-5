import { prepararCenario, type PedidoCenario } from "./prepararCenario";
import { FalhaGeracaoCenario } from "../dados/gerarCenario";

self.onmessage = ({ data }: MessageEvent<PedidoCenario>) => {
  try { self.postMessage({ resultado: prepararCenario(data) }); }
  catch (erro) {
    self.postMessage({ erro: erro instanceof FalhaGeracaoCenario ? erro.message : "Os dados da demonstração são incompatíveis ou estão danificados." });
  }
};

import { cenarioSchema, type Cenario } from "./contratosCenario";
import { compactarCenario, descompactarCenario } from "./persistenciaCenario";
import { gerarDadosCenario } from "../dados/gerarCenario";

export type PedidoCenario = { tipo: "salvar"; estado: Cenario } |
  { tipo: "novo"; dataBase: string; geracao: string } |
  { tipo: "ler"; raw: string };
export function prepararCenario(pedido: PedidoCenario) {
  const estado = cenarioSchema.parse(pedido.tipo === "ler" ? JSON.parse(descompactarCenario(pedido.raw)) : pedido.tipo === "salvar" ? pedido.estado : {
    versao: 1, massa: 3, geracao: pedido.geracao, dataBase: pedido.dataBase, revisao: 0,
    dados: gerarDadosCenario(pedido.dataBase),
  });
  return { estado, raw: pedido.tipo === "ler" ? pedido.raw : compactarCenario(JSON.stringify(estado)) };
}

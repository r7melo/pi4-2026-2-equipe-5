import { podeAlterarQuantidadeMaterial } from "@/shared/constants/statusLogistico";
import { formatarMoeda } from "@/shared/lib/moeda";
import type { NomePerfil } from "@/shared/types/autorizacao";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import type { Produto } from "@/shared/types/produtos";
import type { AtualizarMaterialPayload } from "../types/gestaoMateriais";

export interface DadosEditorMaterial {
  produtoId: number;
  tipo: string;
  quantidade: number;
  quantidadeUtilizada?: number | null;
  statusLogistico: StatusLogistico;
}

export function montarAlteracaoMaterial(
  material: Material,
  dados: DadosEditorMaterial,
  perfil: NomePerfil | undefined,
  podeAlterarStatus: boolean,
): AtualizarMaterialPayload {
  return {
    ...(podeAlterarQuantidadeMaterial(perfil, material) && dados.quantidade !== material.quantidade
      ? { quantidade: dados.quantidade } : {}),
    ...(podeAlterarStatus && dados.statusLogistico !== material.statusLogistico
      ? { statusLogistico: dados.statusLogistico } : {}),
    ...(podeAlterarStatus && dados.quantidadeUtilizada != null && dados.quantidadeUtilizada !== material.quantidadeUtilizada
      ? { quantidadeUtilizada: dados.quantidadeUtilizada } : {}),
  };
}

export function opcoesCatalogoMaterial(produtos: Produto[], podeVerValores: boolean) {
  return produtos.map(prod => ({
    valor: String(prod.id),
    rotulo: prod.nome,
    subtitulo: `${prod.tipo ? `${prod.tipo} · ` : ""}Unidade: ${prod.unidade}${
      podeVerValores && typeof prod.precoUnitario === "number" ? ` · ${formatarMoeda(prod.precoUnitario)}` : ""
    }`,
    textoBusca: [prod.nome, prod.tipo, prod.unidade].filter(Boolean).join(" "),
  }));
}

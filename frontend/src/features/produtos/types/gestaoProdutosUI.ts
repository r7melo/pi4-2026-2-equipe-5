import type { Produto } from "@/shared/types/produtos";

export type StatusFiltroProduto = "ativos" | "inativos" | "todos";

export type DialogoProduto =
  | { tipo: "fechado" }
  | { tipo: "cadastro" }
  | { tipo: "edicao"; produto: Produto }
  | { tipo: "status"; produto: Produto };

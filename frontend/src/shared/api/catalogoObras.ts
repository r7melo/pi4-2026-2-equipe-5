import { api } from "@/shared/api/api";
import type { CatalogoObras } from "@/shared/types/catalogoObras";

export async function buscarCatalogoObras(signal: AbortSignal): Promise<CatalogoObras> {
  const itens: CatalogoObras["itens"] = [];
  let page = 1;
  let total: number;
  do {
    const { data } = await api.get<CatalogoObras>("/obras", { params: { page, pageSize: 100 }, signal });
    itens.push(...data.itens);
    total = data.total ?? itens.length;
    if (data.itens.length === 0) break;
    page += 1;
  } while (itens.length < total);
  return { itens, total: itens.length };
}

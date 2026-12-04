import { isoParaDataBR } from "@/shared/lib/datas/br";
export function formatarMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function rotuloPeriodo(inicio?: string, fim?: string): string {
  if (inicio && fim) return `${isoParaDataBR(inicio)} a ${isoParaDataBR(fim)}`;
  if (inicio) return `A partir de ${isoParaDataBR(inicio)}`;
  if (fim) return `Até ${isoParaDataBR(fim)}`;
  return "Sem restrição de período";
}

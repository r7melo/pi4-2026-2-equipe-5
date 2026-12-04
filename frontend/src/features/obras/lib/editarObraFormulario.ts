import { dataCivilValida } from "@/shared/lib/datas/civil";
import { ErroTemporal } from "@/shared/lib/datas/instantes";
import { z } from "zod";
import type { ObraDetalhe, EditarObraPayload } from "@/shared/types/obras";

export const editarObraFormSchema = z.object({
  cidade: z.string().trim().min(2, "Informe ao menos 2 caracteres para a cidade"),
  endereco: z.string().trim().min(3, "Informe um endereço válido"),
  categoria: z.enum(["Residencial", "Comercial"]),
  quantidadePaineis: z
    .number({ error: "Informe a quantidade de painéis" })
    .int("Deve ser um número inteiro")
    .positive("A quantidade deve ser maior que zero"),
  quantidadeInversores: z
    .number({ error: "Informe a quantidade de inversores" })
    .int("Deve ser um número inteiro")
    .min(0, "A quantidade não pode ser negativa"),
  prazoContratualDias: z
    .number({ error: "Informe o prazo contratual" })
    .int("Deve ser um número inteiro")
    .positive("O prazo contratual deve ser de ao menos 1 dia"),
  dataInicioEstimada: z.string().refine(v => !v || dataCivilValida(v), "Informe uma data válida").optional(),
  dataFimEstimada: z.string().refine(v => !v || dataCivilValida(v), "Informe uma data válida").optional(),
  descricao: z.string().optional(),
});

export type EditarObraFormData = z.infer<typeof editarObraFormSchema>;

export type ValoresIniciaisEdicaoObra = Omit<EditarObraFormData, "prazoContratualDias"> & { prazoContratualDias: number | undefined };

export function mapearValoresFormularioObra(obra: ObraDetalhe): ValoresIniciaisEdicaoObra {
  for (const valor of [obra.dataInicioEstimada, obra.dataFimEstimada]) {
    if (valor && !dataCivilValida(valor)) throw new ErroTemporal("Foi recebida uma data estimada inválida.");
  }
  return {
    cidade: obra.cliente?.cidade || "",
    endereco: obra.endereco || "",
    categoria: obra.categoria === "Comercial" ? "Comercial" : "Residencial",
    quantidadePaineis: obra.quantidadePaineis ?? 1,
    quantidadeInversores: obra.quantidadeInversores ?? 1,
    prazoContratualDias: obra.pagamento?.prazoContratualDias,
    dataInicioEstimada: obra.dataInicioEstimada ?? "",
    dataFimEstimada: obra.dataFimEstimada ?? "",
    descricao: obra.descricao || "",
  };
}

export function mapearPayloadEdicaoObra(dados: EditarObraFormData): EditarObraPayload {
  return {
    cidade: dados.cidade,
    endereco: dados.endereco,
    categoria: dados.categoria,
    quantidadePaineis: dados.quantidadePaineis,
    quantidadeInversores: dados.quantidadeInversores,
    dataInicioEstimada: dados.dataInicioEstimada?.trim() || undefined,
    dataFimEstimada: dados.dataFimEstimada?.trim() || undefined,
    descricao: dados.descricao || undefined,
    pagamento: { prazoContratualDias: dados.prazoContratualDias },
  };
}

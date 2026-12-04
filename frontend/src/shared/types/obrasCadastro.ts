import { dataCivilValida } from "@/shared/lib/datas/civil";
import { z } from "zod";

export const criarObraPayloadSchema = z.object({
  clienteId: z.coerce.number({ error: "Selecione um cliente cadastrado" }).int().positive("Selecione um cliente cadastrado"),
  categoria: z.enum(["Residencial", "Comercial"]).default("Residencial"),
  quantidadePaineis: z.coerce.number().int().min(1, "Quantidade de painéis deve ser maior que zero"),
  quantidadeInversores: z.coerce.number().int().min(0, "Quantidade de inversores não pode ser negativa").default(1),
  endereco: z.string().trim().min(1, "Informe o endereço da obra"),
  descricao: z.string().transform(valor => valor.trim() || undefined).optional(),
  dataInicioEstimada: z.string().refine((v): boolean => dataCivilValida(v), "Informe uma data de início válida"),
  dataFimEstimada: z.string().refine((v): boolean => dataCivilValida(v), "Informe uma data de término válida"),
  prazoContratualDias: z.coerce.number().int().min(1, "Prazo contratual deve ser maior que zero"),
}).strict();

export const novaObraSchema = criarObraPayloadSchema.extend({
  clienteNome: z.string().optional(),
  cidade: z.string().optional(),
}).superRefine((data, ctx) => {
  if (dataCivilValida(data.dataInicioEstimada) && dataCivilValida(data.dataFimEstimada) && data.dataFimEstimada < data.dataInicioEstimada) {
    ctx.addIssue({ code: "custom", message: "Data Final menor que Data Inicial", path: ["dataFimEstimada"] });
  }
});

export type CriarObraPayload = z.infer<typeof criarObraPayloadSchema>;
export type NovaObraInput = z.input<typeof novaObraSchema>;
export type NovaObraFormData = z.infer<typeof novaObraSchema>;

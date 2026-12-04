import { z } from "zod";
import { instanteISOValido } from "@/shared/lib/datas/instantes";

const id = z.number().int().positive().refine(Number.isSafeInteger);
/** Formato atual: não infere o tipo de ação a partir dos estados ou da descrição. */
export const historicoObraSchema = z.object({
  id, obraId: id, tipoAcao: z.string().min(1),
  statusAnterior: z.string().nullable(), statusNovo: z.string().nullable(),
  dataAlteracao: z.string().refine((valor): boolean => instanteISOValido(valor)),
  observacao: z.string().nullish().transform(valor => valor ?? undefined),
  usuario: z.object({ id, nome: z.string().min(1) }),
});

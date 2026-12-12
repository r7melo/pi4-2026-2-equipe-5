import { armazenamentoCenario } from "../core/estadoCenario";
import { EMAIL_USUARIO } from "@/shared/constants/emailUsuario";
import { z } from "zod";

export const CHAVE_GESTAO = "mock_gestao_usuarios_v1";
const id = z.number().int().positive().refine(Number.isSafeInteger);
export const contaGestaoSchema = z.object({
  id, nome: z.string().trim().min(3).max(200), email: z.string().max(200).regex(EMAIL_USUARIO),
  perfil: z.enum(["Administrador", "Engenharia", "Financeiro", "InstaladorCampo"]),
  ativo: z.boolean(),
});
const schema = z.object({
  versao: z.literal(1), novos: z.array(contaGestaoSchema.extend({ senhaHash: z.string().regex(/^[a-f0-9]{64}$/) })), contas: z.record(z.string(), contaGestaoSchema),
  revisoes: z.record(z.string(), z.string().min(1)),
  acessos: z.record(z.string(), z.number().int().nonnegative().refine(Number.isSafeInteger)),
}).strict();
export type EstadoGestao = z.infer<typeof schema>;
export function lerGestao(): EstadoGestao {
  const raw = armazenamentoCenario.getItem(CHAVE_GESTAO);
  if (raw === null) throw new Error("Gestão da demonstração ausente.");
  return schema.parse(JSON.parse(raw));
}
/** Uma única escrita confirma conta, vínculos e revogação. Nunca altera a chave de senha. */
export function gravarGestao(estado: EstadoGestao): void {
  armazenamentoCenario.setItem(CHAVE_GESTAO, JSON.stringify(schema.parse(estado)));
}
// A revogação é conferida em cada requisição, sem revalidar todas as contas quando nada mudou.
let indiceAcessos: { raw: string | null; acessos: Record<string, number> } | undefined;
export function revisaoAcesso(email: string): number {
  const raw = armazenamentoCenario.getItem(CHAVE_GESTAO);
  if (!indiceAcessos || indiceAcessos.raw !== raw) indiceAcessos = { raw, acessos: lerGestao().acessos };
  return indiceAcessos.acessos[email] ?? 0;
}

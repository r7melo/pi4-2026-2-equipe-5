import { historicoObraSchema } from "@/shared/lib/historicoObra";
import { VALIDADE_LINK_CRONOGRAMA_MS } from "@/shared/constants/compartilhamentoCronograma";
import { dataCivilValida } from "@/shared/lib/datas/civil";
import { instanteISOValido } from "@/shared/lib/datas/instantes";
import { equipeTemporalSchema } from "@/shared/lib/equipeTemporal";
import { z } from "zod";
import { COLUNA_FINANCEIRA_IDS, TAG_FINANCEIRA_IDS } from "@/shared/types/relatorios";

export const camposFluxoFinanceiroSchema = z.object({
  colunaFinanceira: z.enum(COLUNA_FINANCEIRA_IDS).optional(),
  liberadaParaObra: z.boolean().optional(),
  tags: z.array(z.enum(TAG_FINANCEIRA_IDS)).optional(),
});
const id = z.number().int().positive().refine(Number.isSafeInteger);
const registro = z.object({ id }).passthrough();
const status = z.enum(["MaterialComprado", "NoDeposito", "Separado", "EmAndamento", "Concluido", "Assistencia"]);
const subStatusPosObra = z.enum(["Assistencia", "AssistenciaConcluida"]).nullish();
const data = z.string().refine((v): boolean => dataCivilValida(v));
const instante = z.string().refine((v): boolean => instanteISOValido(v));
const dataOpcional = data.nullish();
const autor = z.object({ id, nome: z.string().min(1) });
const obra = registro.extend({ clienteNome: z.string().min(1), status, subStatusPosObra, categoria: z.string(), quantidadePaineis: z.number().nonnegative(), dataFimEstimada: dataOpcional, dataFimReal: dataOpcional });
const detalhe = registro.extend({ status, subStatusPosObra, cliente: registro.extend({ nome: z.string().min(1) }), pagamento: registro.extend({ prazoContratualDias: z.number().nonnegative(), dataConfirmacao: dataOpcional }), dataInicioReal: dataOpcional, dataInicioEstimada: dataOpcional, dataFimEstimada: dataOpcional, dataFimReal: dataOpcional });
const programa = registro.extend({ obraId: id, equipe: equipeTemporalSchema, dataInicio: data, dataFim: data, prioridade: z.number(), duracaoEstimadaDias: z.number().positive() });
const material = registro.extend({ obraId: id, produtoId: id, produtoNome: z.string().trim().min(1), tipo: z.string().optional(), quantidade: z.number().nonnegative(), statusLogistico: z.enum(["EmSolicitacao", "Comprado", "EmTransito", "Disponivel", "Utilizado"]) });
const historico = historicoObraSchema;
const comentario = registro.extend({ obraId: id, tipo: z.enum(["Cartao", "Manutencao", "Timeline"]).optional(), descricao: z.string(), dataRegistro: instante, usuario: autor });
const relatorio = z.object({ obraId: id, receita: z.number(), custoTotal: z.number(), lucro: z.number(), itens: z.array(z.object({ descricao: z.string(), valor: z.number() })) }).passthrough();
const itemCusto = camposFluxoFinanceiroSchema.extend({ custoMaoObra: z.number().nullable().optional(), custoInsumos: z.number().nullable().optional(), valorObra: z.number().nullable().optional(), dataConfirmacaoPagamento: dataOpcional });
const gestao = z.object({ versao: z.literal(1), novos: z.array(registro), contas: z.record(z.string(), registro), revisoes: z.record(z.string(), z.string()), acessos: z.record(z.string(), z.number()) }).strict();
const formatos: Record<string, z.ZodType> = {
  mock_obras_v3: z.array(obra), mock_detalhes_v1: z.record(z.string(), detalhe),
  mock_clientes_v1: z.array(registro.extend({ nome: z.string(), cidade: z.string(), endereco: z.string() })),
  mock_programacoes_v4: z.array(programa), mock_materiais: z.array(material),
  mock_historico: z.array(historico), mock_comentarios: z.array(comentario),
  mock_relatorios_v1: z.record(z.string(), relatorio),
  mock_custos_obras_v1: z.record(z.string(), itemCusto),
  mock_gestao_usuarios_v1: gestao,
  mock_links_cronograma_v1: z.array(z.object({ token: z.string(), usuarioId: id, dataInicio: data, dataFim: data, expiraEm: instante, criadoEm: z.number().finite().positive().refine(v => Number.isFinite(new Date(v).getTime())) }).refine(link => Date.parse(link.expiraEm) === link.criadoEm + VALIDADE_LINK_CRONOGRAMA_MS)),
  mock_seguranca_senhas_v1: z.object({ versao: z.literal(1), contas: z.record(z.string(), z.unknown()), links: z.record(z.string(), z.unknown()) }).strict(),
  mock_tentativas_v1: z.record(z.string(), z.number().int().nonnegative()),
  mock_excluidas_v1: z.record(z.string(), z.object({ obra, detalhe, excluidaEm: instante })),
};
export const cenarioSchema = z.object({
  versao: z.literal(1), massa: z.literal(3), geracao: z.string().uuid(), dataBase: data,
  revisao: z.number().int().nonnegative().refine(Number.isSafeInteger), dados: z.record(z.string(), z.string()),
}).strict().superRefine((valor, ctx) => {
  for (const [chave, formato] of Object.entries(formatos)) {
    try { formato.parse(JSON.parse(valor.dados[chave])); }
    catch { ctx.addIssue({ code: "custom", path: ["dados", chave], message: "Dados da demonstracao invalidos." }); }
  }
}).transform(estado => {
  // Retira somente a coleção removida; os demais cadastros e a geração continuam válidos.
  if (!Object.hasOwn(estado.dados, 'mock_homologacoes_v1')) return estado;
  const dados = { ...estado.dados };
  delete dados.mock_homologacoes_v1;
  return { ...estado, dados };
});
export type Cenario = z.infer<typeof cenarioSchema>;

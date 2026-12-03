import type { NomePerfil } from "@/shared/types/autorizacao";
import type { Material, StatusLogistico } from "@/shared/types/materiais";

export interface MetaStatusLogistico {
  valor: StatusLogistico;
  rotulo: string;
  rotuloTitulo: string;
  rotuloTabela: string;
  badgeClasse: string;
  classeBotaoLote: string;
}

/** Metadados canônicos de StatusLogistico e contrastes WCAG AA claro/escuro (RF-06, RN-08). */
export const STATUS_LOGISTICO_OPCOES: ReadonlyArray<MetaStatusLogistico> = [
  {
    valor: "EmSolicitacao",
    rotulo: "Em Solicitação",
    rotuloTitulo: "Em Solicitação",
    rotuloTabela: "Em Solicitação",
    badgeClasse: "bg-accent-light text-accent border-accent-border",
    classeBotaoLote:
      "border-accent-border bg-accent-light text-accent hover:bg-accent hover:text-primary-foreground",
  },
  {
    valor: "Comprado",
    rotulo: "Comprado",
    rotuloTitulo: "Comprado",
    rotuloTabela: "Pedido Comprado",
    badgeClasse: "bg-warning-light text-warning border-warning-border",
    classeBotaoLote:
      "border-warning-border bg-warning-light text-warning hover:bg-warning hover:text-primary-foreground",
  },
  {
    valor: "EmTransito",
    rotulo: "Em trânsito",
    rotuloTitulo: "Em Trânsito",
    rotuloTabela: "Em Trânsito",
    badgeClasse: "bg-info-light text-info border-info-border",
    classeBotaoLote:
      "border-info-border bg-info-light text-info hover:bg-info hover:text-primary-foreground",
  },
  {
    valor: "Disponivel",
    rotulo: "Disponível",
    rotuloTitulo: "Disponível",
    rotuloTabela: "Disponível no Depósito",
    badgeClasse: "bg-success-light text-success border-success-border",
    classeBotaoLote:
      "border-success-border bg-success-light text-success hover:bg-success hover:text-primary-foreground",
  },
  {
    valor: "Utilizado",
    rotulo: "Utilizado",
    rotuloTitulo: "Utilizado",
    rotuloTabela: "Instalado na Obra",
    badgeClasse: "bg-muted text-foreground-muted border-border-subtle",
    classeBotaoLote:
      "border-border-subtle bg-muted text-foreground-muted hover:bg-foreground-muted hover:text-primary-foreground",
  },
];

/** Etapas operacionais pós-solicitação usadas nas ações em lote e no filtro gargalo do Kanban. */
export const STATUS_LOGISTICO_OPERACIONAIS: ReadonlyArray<MetaStatusLogistico> =
  STATUS_LOGISTICO_OPCOES.filter((opcao) => opcao.valor !== "EmSolicitacao");

export function statusLogisticoValido(status: unknown): status is StatusLogistico {
  return STATUS_LOGISTICO_OPCOES.some(opcao => opcao.valor === status);
}

/** Status ausente ou desconhecido é um erro de dados, nunca uma etapa presumida. */
export function obterMetaStatusLogistico(status: unknown): MetaStatusLogistico {
  const meta = STATUS_LOGISTICO_OPCOES.find(opcao => opcao.valor === status);
  if (!meta) throw new Error("Status logístico ausente ou inválido.");
  return meta;
}

/** RF-06 / RN-08: inclusão, edição cadastral e exclusão de insumos. */
export function podeGerenciarCadastroMaterial(perfil?: NomePerfil | null): boolean {
  return perfil === "Administrador" || perfil === "Engenharia";
}

/** RF-06 / 04-regras-negocio.md:239: alteração de status logístico na tela /obras/:id/materiais. */
export function podeAlterarStatusMaterialObra(perfil?: NomePerfil | null): boolean {
  return perfil === "Administrador" || perfil === "Financeiro";
}

/** RF-06 / RN-08: edição de status durante modal/drawer cadastral (Financeiro é leitura no Kanban). */
export function podeAlterarStatusEmEdicaoCadastral(perfil?: NomePerfil | null): boolean {
  return perfil === "Administrador";
}

export const MENSAGEM_MATERIAL_JA_COMPRADO = "A quantidade e a exclusão só podem ser alteradas enquanto o material está em solicitação. Atualize a lista para conferir a etapa atual.";

export function proximoStatusLogistico(status?: StatusLogistico | null): StatusLogistico | null {
  const indice = STATUS_LOGISTICO_OPCOES.findIndex(opcao => opcao.valor === status);
  return indice >= 0 ? STATUS_LOGISTICO_OPCOES[indice + 1]?.valor ?? null : null;
}

export function opcoesTransicaoMaterial(status?: StatusLogistico | null): ReadonlyArray<MetaStatusLogistico> {
  const indice = STATUS_LOGISTICO_OPCOES.findIndex(opcao => opcao.valor === status);
  return indice < 0 ? [] : STATUS_LOGISTICO_OPCOES.slice(indice);
}

/** Etapas que o backend deve confirmar, em ordem, para chegar ao destino. */
export function caminhoAvancoMaterial(atual: StatusLogistico | null | undefined, destino: StatusLogistico): StatusLogistico[] | null {
  const origem = STATUS_LOGISTICO_OPCOES.findIndex(opcao => opcao.valor === atual);
  const fim = STATUS_LOGISTICO_OPCOES.findIndex(opcao => opcao.valor === destino);
  if (origem < 0 || fim < origem) return null;
  return STATUS_LOGISTICO_OPCOES.slice(origem + 1, fim + 1).map(opcao => opcao.valor);
}

export function podeAlterarQuantidadeMaterial(perfil: NomePerfil | null | undefined, material: Material): boolean {
  return podeGerenciarCadastroMaterial(perfil) && material.statusLogistico === "EmSolicitacao";
}

export const podeExcluirMaterial = podeAlterarQuantidadeMaterial;

/** Oferece destinos posteriores; cada item percorrerá suas etapas intermediárias. */
export function statusPermitidosLote(materiais: readonly Material[]): ReadonlyArray<MetaStatusLogistico> {
  const destinos = new Set(materiais.flatMap(m => opcoesTransicaoMaterial(m.statusLogistico).slice(1).map(o => o.valor)));
  return STATUS_LOGISTICO_OPCOES.filter(opcao => destinos.has(opcao.valor));
}

export function planejarLoteStatus(materiais: readonly Material[], destino: StatusLogistico) {
  const alterar: number[] = [];
  const manter: number[] = [];
  const ignorar: number[] = [];
  for (const material of materiais) {
    if (material.statusLogistico === destino) manter.push(material.id);
    else if (caminhoAvancoMaterial(material.statusLogistico, destino)?.length) alterar.push(material.id);
    else ignorar.push(material.id);
  }
  return { alterar, manter, ignorar };
}

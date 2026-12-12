import { hojeCivilOperacional } from "@/shared/lib/datas/instantes";
import { cenarioSchema, type Cenario } from "./contratosCenario";
import { prepararCenarioSemBloquear } from "./prepararCenarioSemBloquear";
import { registrarEfeitoDemonstracao, registrarContextoDemonstracao } from "@/shared/lib/contextoDemonstracao";
import { descompactarCenario } from "./persistenciaCenario";
import { descartarAcervoObsoleto } from "./descartarAcervoObsoleto";

// Identificador persistido mantido para preservar a massa e as sessões já em uso.
export const CHAVE_CENARIO = "mock_demonstracao_overcharge_v2";
export const EVENTO_CENARIO = "demonstracao:alterada";
export interface ContextoGravacaoCenario { obraMovidaId?: number }
const TRAVA = "zl-demonstracao-v1";
let transacao: Cenario | undefined;
let somenteLeitura = false;
let cache: { raw: string; estado: Cenario } | undefined;
let leituraEmVoo: { raw: string; promessa: Promise<void> } | undefined;

export class FalhaCenario extends Error {
  constructor(mensagem: string) { super(mensagem); this.name = "FalhaCenario"; }
}
export function lerBaseCenario(): string | null {
  try { return localStorage.getItem(CHAVE_CENARIO); }
  catch { throw new FalhaCenario("O navegador não permitiu ler a demonstração. Libere o armazenamento e tente novamente."); }
}
export function lerCenario(): Cenario {
  const raw = lerBaseCenario();
  if (raw === null) throw new FalhaCenario(mensagemLegado() ?? "Restaure a demonstração para continuar.");
  try {
    if (cache?.raw === raw) return cache.estado;
    const estado = cenarioSchema.parse(JSON.parse(descompactarCenario(raw)));
    Object.freeze(estado.dados); Object.freeze(estado);
    cache = { raw, estado }; return estado;
  }
  catch { throw new FalhaCenario("Os dados da demonstração são incompatíveis ou estão danificados. Restaure para continuar."); }
}
/** Pré-hidrata os caminhos assíncronos sem jamais publicar uma imagem canônica ultrapassada. */
export async function prepararLeituraCenario(): Promise<void> {
  for (;;) {
    const raw = lerBaseCenario();
    if (raw === null || cache?.raw === raw) return;
    const trabalho = leituraEmVoo?.raw === raw ? leituraEmVoo : {
      raw,
      promessa: prepararCenarioSemBloquear({ tipo: "ler", raw }).then(({ estado }) => {
        if (lerBaseCenario() !== raw) return;
        Object.freeze(estado.dados); Object.freeze(estado);
        cache = { raw, estado };
      }),
    };
    leituraEmVoo = trabalho;
    try {
      // oxlint-disable-next-line no-await-in-loop
      await trabalho.promessa;
    } catch {
      if (lerBaseCenario() === raw) throw new FalhaCenario("Os dados da demonstração são incompatíveis ou estão danificados. Restaure para continuar.");
    } finally { if (leituraEmVoo === trabalho) leituraEmVoo = undefined; }
  }
}
export function geracaoCenario(): string { return (transacao ?? lerCenario()).geracao; }
registrarContextoDemonstracao(() => {
  try { return lerCenario().geracao; } catch { return ""; }
});
function publicar(contexto?: ContextoGravacaoCenario): void { window.dispatchEvent(new CustomEvent(EVENTO_CENARIO, { detail: contexto })); }
async function confirmar(estado: Cenario | undefined, contexto?: ContextoGravacaoCenario): Promise<void> {
  // O worker libera a interface, mas a trava só termina após a gravação canônica e sua publicação.
  const { estado: validado, raw } = await prepararCenarioSemBloquear(estado
    ? { tipo: "salvar", estado }
    : { tipo: "novo", dataBase: dataLocalCenario(), geracao: crypto.randomUUID() });
  try { localStorage.setItem(CHAVE_CENARIO, raw); }
  catch { throw new FalhaCenario("Não foi possível salvar a demonstração. Verifique o espaço e a permissão de armazenamento e tente novamente."); }
  Object.freeze(validado.dados); Object.freeze(validado);
  cache = { raw, estado: validado };
  publicar(contexto);
}
async function coordenar<T>(tarefa: () => Promise<T> | T): Promise<T> {
  if (!navigator.locks) throw new FalhaCenario("Este navegador não permite coordenar a demonstração entre abas.");
  try { return await navigator.locks.request(TRAVA, { mode: "exclusive", signal: AbortSignal.timeout(15000) }, tarefa); }
  catch (erro) {
    if (erro instanceof DOMException && ["AbortError", "TimeoutError"].includes(erro.name)) throw new FalhaCenario("A demonstração está ocupada em outra aba. Tente novamente em instantes.");
    throw erro;
  }
}
function mensagemLegado(): string | undefined {
  // Outra aba antiga nao publica seu sessionStorage. Marcadores globais sao conservadores.
  const exclusivo = [sessionStorage, localStorage].some(storage => Object.keys(storage).some(chave =>
    /^mock_(obras|equipes|programacoes|materiais|historico|comentarios|usuarios|links_cronograma|seguranca_senhas|gestao_usuarios)/.test(chave)));
  if (exclusivo) return "Há dados de uma demonstração anterior neste navegador. Confirme a restauração para usar o novo cenário.";
  if (localStorage.getItem("auth-storage") !== null || localStorage.getItem("zl_clientes_cadastrados_novos") !== null) {
    return "Há dados anteriores nesta aplicação. Confirme a criação da demonstração; os dados reais serão preservados.";
  }
}
export function dataLocalCenario(): string {
  return hojeCivilOperacional();
}
export async function iniciarCenario(): Promise<void> {
  await coordenar(async () => {
    descartarAcervoObsoleto(localStorage);
    if (lerBaseCenario() !== null) { await prepararLeituraCenario(); lerCenario(); return; }
    const legado = mensagemLegado();
    if (legado) throw new FalhaCenario(legado);
    await confirmar(undefined);
  });
}
export async function restaurarCenario(baseConfirmada: string | null): Promise<void> {
  await coordenar(async () => {
    if (lerBaseCenario() !== baseConfirmada) throw new FalhaCenario("A demonstração mudou. Confira o cenário atual e confirme novamente.");
    await confirmar(undefined);
  });
}
/** Leituras e efeitos de um handler usam a mesma imagem, com commit unico. */
export async function executarTransacaoCenario<T>(origem: string, tarefa: () => Promise<T>, deveConfirmar: (resultado: T) => boolean, contexto?: ContextoGravacaoCenario): Promise<T> {
  return coordenar(async () => {
    const estado = lerCenario();
    if (estado.geracao !== origem) throw new FalhaCenario("A demonstração foi restaurada. Refaça a operação.");
    // Os valores de dados são strings imutáveis: basta isolar o mapa para o commit.
    transacao = { ...estado, dados: { ...estado.dados } };
    try {
      const resultado = await tarefa();
      const proximo = transacao;
      if (deveConfirmar(resultado) && (Object.keys(proximo.dados).length !== Object.keys(estado.dados).length || Object.keys(proximo.dados).some(chave => proximo.dados[chave] !== estado.dados[chave]))) {
        proximo.revisao++;
        await confirmar(proximo, contexto);
      }
      return resultado;
    } finally { transacao = undefined; }
  });
}
export const armazenamentoCenario = {
  getItem(chave: string): string | null { return (transacao ?? lerCenario()).dados[chave] ?? null; },
  setItem(chave: string, valor: string): void {
    if (!transacao || somenteLeitura) throw new FalhaCenario("Gravação fora da transação da demonstração.");
    transacao.dados[chave] = valor;
  },
};
export function lerDadosCenario<T>(chave: string): T {
  const raw = armazenamentoCenario.getItem(chave);
  if (raw === null) throw new FalhaCenario("Dados da demonstração ausentes.");
  return JSON.parse(raw) as T;
}
export function salvarDadosCenario(chave: string, dados: unknown): void { armazenamentoCenario.setItem(chave, JSON.stringify(dados)); }

// Clipboard nao e cancelavel: o reset espera o efeito ja iniciado terminar.
registrarEfeitoDemonstracao((origem, tarefa) => coordenar(async () => {
  if (lerCenario().geracao !== origem) throw new FalhaCenario("A demonstração foi restaurada.");
  await tarefa();
}));

/** Projecoes GET capturam os dados antes do primeiro await; binarios usam essa copia. */
export function executarLeituraCenario<T>(origem: string, tarefa: () => T): T {
  const anterior = transacao, flagAnterior = somenteLeitura;
  const atual = lerCenario();
  if (atual.geracao !== origem) throw new FalhaCenario("A demonstração foi restaurada. Refaça a consulta.");
  transacao = { ...atual, dados: { ...atual.dados } }; somenteLeitura = true;
  try { return tarefa(); } finally { transacao = anterior; somenteLeitura = flagAnterior; }
}

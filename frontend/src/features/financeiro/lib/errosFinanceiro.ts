export const MENSAGEM_ERRO_CONSULTA_DRE =
  "Não foi possível consultar os custos e o demonstrativo desta obra. Tente novamente.";
export const MENSAGEM_ERRO_ENVIO_CUSTOS =
  "Não foi possível atualizar os valores da obra. Tente novamente.";

export function statusHttpErro(erro: unknown): number | undefined {
  if (!erro || typeof erro !== "object") return undefined;
  const reg = erro as { response?: { status?: unknown }; status?: unknown };
  if (reg.response && typeof reg.response === "object" && typeof reg.response.status === "number") {
    return reg.response.status;
  }
  return typeof reg.status === "number" ? reg.status : undefined;
}

function extrairDeObjetoMensagem(obj: unknown): string | null {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const reg = obj as { error?: unknown; message?: unknown };
  if (reg.error && typeof reg.error === "object" && !Array.isArray(reg.error)) {
    const interno = reg.error as { message?: unknown };
    if (typeof interno.message === "string" && interno.message.trim() !== "") {
      return interno.message.trim();
    }
  }
  if (typeof reg.message === "string" && reg.message.trim() !== "") {
    return reg.message.trim();
  }
  return null;
}

/** Extrai exclusivamente do envelope JSON da resposta; nunca expõe AxiosError.message cru. */
export function extrairMensagemErroApi(erro: unknown, fallback: string): string {
  if (!erro || typeof erro !== "object") return fallback;
  const reg = erro as { response?: { data?: unknown }; data?: unknown };
  const deResponse = extrairDeObjetoMensagem(reg.response?.data);
  if (deResponse) return deResponse;
  const deData = extrairDeObjetoMensagem(reg.data);
  if (deData) return deData;
  return fallback;
}


import { describe, expect, it } from "vitest";
import { extrairErroBlob } from "./arquivoInstalacao";

describe("erros da exportação de instalação", () => {
  it.each([
    [400, "EXPORT_LIMIT", "limite de exportação"],
    [422, "EXPORT_TEXT_LIMIT", "sem cortes"],
    [500, "EXPORT_GENERATION_FAILED", "configuração de exportação"],
    [403, "ACCESS_DENIED", "permissão"],
    [404, "OBRA_NOT_FOUND", "Obra não encontrada"],
    [400, "INVALID_PARAMETER", "Formato de exportação inválido"],
  ])("decodifica o envelope Blob %s/%s sem exibir texto arbitrário", async (status, codigo, mensagem) => {
    const erro = { response: { status, data: new Blob([JSON.stringify({ error: { code: codigo, message: "texto arbitrário" } })]) } };
    expect(await extrairErroBlob(erro)).toEqual({ status, codigo, mensagem: expect.stringContaining(mensagem) });
  });
  it("preserva erro genérico para resposta desconhecida", async () => {
    expect((await extrairErroBlob({ response: { status: 500, data: "resposta inválida" } })).mensagem).toBe("Não foi possível gerar o arquivo.");
  });
});

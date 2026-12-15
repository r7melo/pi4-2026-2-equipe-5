import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/modoApi", () => ({ CHAVE_AUTH_ATUAL: "auth-storage", MOCK_ATIVO: false }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("restauração de sessão antes da montagem das rotas", () => {
  it.each([
    [null, false],
    ["inválida", false],
    ["2026-12-14T12:00:00Z", false],
    ["2026-12-15T12:00:00Z", false],
    ["2026-12-16T12:00:00Z", true],
  ])("restaura expiresAt=%s somente quando vigente", async (expiresAt, vigente) => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-15T12:00:00Z"));
    const usuario = { id: 1, nome: "QA", email: "qa@example.test", perfil: { id: 2, nomePerfil: "Engenharia", permissoes: [] } };
    const memoria = new Map([["auth-storage", JSON.stringify({ state: { token: "token-qa", usuario, expiresAt }, version: 0 })]]);
    vi.stubGlobal("localStorage", {
      getItem: (chave: string) => memoria.get(chave) ?? null,
      setItem: (chave: string, valor: string) => memoria.set(chave, valor),
      removeItem: (chave: string) => memoria.delete(chave),
    });
    const { useAuthStore } = await import("./useAuthStore");
    const estado = useAuthStore.getState();
    expect(estado.token).toBe(vigente ? "token-qa" : null);
    expect(estado.usuario).toEqual(vigente ? usuario : null);
    expect(estado.expiresAt).toBe(vigente ? expiresAt : null);
  });
});

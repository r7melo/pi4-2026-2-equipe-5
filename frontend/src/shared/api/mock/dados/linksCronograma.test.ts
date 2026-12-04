import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buscarLinkCronograma, criarLinkCronograma, STORAGE_LINKS_CRONOGRAMA } from "./linksCronograma";
const memoria = vi.hoisted(() => new Map<string, string>());
vi.mock("../core/estadoCenario", () => ({ armazenamentoCenario: {
  getItem: (k: string) => memoria.get(k) ?? null,
  setItem: (k: string, v: string) => { memoria.set(k, v); },
} }));
beforeEach(() => { memoria.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-04T12:00:00Z")); });
afterEach(() => vi.useRealTimers());
it("aceita somente links da regra atual de trinta dias, inclusive após recarregar", () => {
  const agora = Date.now();
  const novo = criarLinkCronograma({ dataInicio: "2026-12-01", dataFim: "2026-12-31" }, 1);
  expect(Date.parse(novo.expiraEm) - agora).toBe(30 * 86400000);
  const persistido = memoria.get(STORAGE_LINKS_CRONOGRAMA)!;
  memoria.set(STORAGE_LINKS_CRONOGRAMA, JSON.stringify(JSON.parse(persistido)));
  vi.setSystemTime(Date.parse(novo.expiraEm) - 1);
  expect(buscarLinkCronograma(novo.token)?.expiraEm).toBe(novo.expiraEm);
  vi.setSystemTime(Date.parse(novo.expiraEm));
  expect(buscarLinkCronograma(novo.token)).toBeUndefined();
});
it("rejeita links de sete dias, sem migrar nem ampliar a validade", () => {
  const antigo = { token: "g86_" + "a".repeat(32), usuarioId: 1, dataInicio: "2026-12-01", dataFim: "2026-12-31", criadoEm: Date.now(), expiraEm: new Date(Date.now() + 7 * 86400000).toISOString() };
  memoria.set(STORAGE_LINKS_CRONOGRAMA, JSON.stringify([antigo]));
  expect(() => buscarLinkCronograma(antigo.token)).toThrow("Cadastro de links inválido");
  expect(() => criarLinkCronograma({ dataInicio: "2026-12-01", dataFim: "2026-12-31" }, 1)).toThrow();
});
it("rejeita deadline incoerente sem apagar a coleção", () => {
  const raw = JSON.stringify([{ token: "g86_" + "b".repeat(32), usuarioId: 1, dataInicio: "2026-12-01", dataFim: "2026-12-31", criadoEm: Date.now(), expiraEm: new Date(Date.now() - 1).toISOString() }]);
  memoria.set(STORAGE_LINKS_CRONOGRAMA, raw);
  expect(() => buscarLinkCronograma("g86_" + "b".repeat(32))).toThrow();
  expect(memoria.get(STORAGE_LINKS_CRONOGRAMA)).toBe(raw);
});

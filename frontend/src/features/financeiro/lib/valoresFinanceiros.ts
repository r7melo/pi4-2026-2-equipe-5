export function normalizarZero(valor: number): number {
  return Object.is(valor, -0) || valor === 0 ? 0 : valor;
}

export function sanitizarNaoNegativo(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) return 0;
  return normalizarZero(valor);
}

export function round2(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return normalizarZero(Number(valor.toFixed(2)));
}

export function emCentavos(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.round(valor * 100);
}


import { describe, it, expect } from 'vitest';
import { calcularJanela } from './useVirtualizacaoColuna';
describe('janela virtual sincronizada', () => {
 const offsets = Array.from({length:10001}, (_,i) => i*100);
 it('mantém orçamento independente de10000 obras no início/meio/fim', () => {
  for (const top of [0, 500000, 999000]) {
   const indices = calcularJanela(offsets, top, 720);
   expect(indices.length).toBeLessThanOrEqual(13);
   expect(indices.every(i => i >= 0 && i < 10000)).toBe(true);
  }
 });
 it('inclui foco distante sem montar intervalo intermediário', () => {
  const indices = calcularJanela(offsets, 0, 720, [9999, 9999, -1]);
  expect(indices).toContain(9999); expect(indices.length).toBeLessThanOrEqual(14);
 });
 it('respeita alturas variáveis e coleção vazia', () => {
  expect(calcularJanela([0], 0, 720)).toEqual([]);
  expect(calcularJanela([0,40,140,160,200], 141, 10, [], 0)).toEqual([2]);
 });
});

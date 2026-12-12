import { expect, it } from 'vitest';
import { dataCivilValida } from './civil';

function referencia(valor: unknown): boolean {
  if (typeof valor !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(valor) || valor.startsWith('0000-')) return false;
  const data = new Date(valor + 'T12:00:00Z');
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

it('preserva a validação civil anterior nas fronteiras de todos os meses de 0001 a 9999', () => {
  let comparacoes = 0;
  for (let ano = 1; ano <= 9999; ano++) {
    for (let mes = 1; mes <= 12; mes++) {
      for (const dia of [0, 1, 28, 29, 30, 31, 32]) {
        const valor = `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
        if (dataCivilValida(valor) !== referencia(valor)) throw new Error(`Divergência para ${valor}`);
        comparacoes++;
      }
    }
  }
  expect(comparacoes).toBe(9999 * 12 * 7);
}, 20000);

it('mantém tipos, formato estrito, ano zero e limites inválidos rejeitados', () => {
  for (const valor of [null, undefined, 20261212, {}, [], new String('2026-12-12'), '', '0000-01-01', '10000-01-01',
    '2026-00-12', '2026-13-01', '2026-1-01', ' 2026-01-01', '2026-01-01\n', '2026-01-01T00:00:00Z', '２０２６-01-01', '2026-02-99']) {
    expect(dataCivilValida(valor)).toBe(referencia(valor));
  }
});

import { expect, it } from 'vitest';
import { indicesJanela } from './useJanelaProdutos';

it('janela variável inclui todas as linhas da tela e mantém vizinhos do foco para Tab', () => {
  const offsets = [0];
  for (let i = 0; i < 10000; i++) offsets.push(offsets.at(-1)! + (i % 3 ? 49 : 98));
  for (const top of [0, 503, 320000, offsets.at(-1)! - 500]) {
    const indices = indicesJanela(offsets, top, 500, 7);
    for (let i = 0; i < 10000; i++) if (offsets[i] < top + 500 && offsets[i + 1] > top) expect(indices).toContain(i);
    expect(indices).toEqual([...new Set(indices)].sort((a, b) => a - b));
    expect(indices).toEqual(expect.arrayContaining([6, 7, 8]));
    expect(indices.length).toBeLessThan(40);
  }
  expect(indicesJanela([0], 0, 500)).toEqual([]);
});

import { describe, expect, it } from 'vitest';
import { carregarPaginasObras } from './useCatalogoOperacionalObras';
import type { ListaObras } from '@/shared/types/obras';
const obra = (id: number) => ({ id, status: 'MaterialComprado' as const, clienteNome: `Cliente ${id}`, categoria: 'Residencial' as const, quantidadePaineis: 1, dataFimEstimada: null });
describe('catálogo integral operacional', () => {
 it('alcança a última obra usando páginas efetivas menores que o solicitado', async () => {
  let chamadas = 0;
  const lista = await carregarPaginasObras(async page => { chamadas++; return { page, pageSize: 100, total: 10000, itens: Array.from({length:100}, (_,i) => obra((page-1)*100+i+1)) }; }, () => {});
  expect(chamadas).toBe(100); expect(lista.itens.at(-1)?.id).toBe(10000); expect(lista.total).toBe(10000);
 });
 it.each(['duplicada', 'total', 'vazia'])('recusa paginação %s sem publicar catálogo parcial', async tipo => {
  await expect(carregarPaginasObras(async page => ({ page, pageSize: 1, total: tipo === 'total' && page > 1 ? 3 : 2, itens: page === 1 || tipo === 'duplicada' ? [obra(1)] : [] }), () => {})).rejects.toThrow();
 });
 it('para antes de pedir página de sessão cancelada e propaga falha', async () => {
  let ativa = true, chamadas = 0;
  const ler = async (page: number): Promise<ListaObras> => { chamadas++; ativa = false; return { page, pageSize: 1, total: 2, itens: [obra(1)] }; };
  await expect(carregarPaginasObras(ler, () => { if (!ativa) throw Error('sessão encerrada'); })).rejects.toThrow('sessão encerrada');
  expect(chamadas).toBe(1);
 });
});

import { afterEach, describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { invalidarConclusoes, revisaoConclusaoObra } from '@/shared/lib/invalidacaoConclusoes';
import { capturarProvasConclusoes, lerProvaConclusao, projetarProvasConclusoes, type ProvaConclusao } from './provasConclusoes';
import { CiclosConclusoes } from './ciclosConclusoes';
import type { ObraKanbanCard } from '../types/kanban';

const clients: QueryClient[] = [];
const cliente = () => { const c = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(c); return c; };
afterEach(() => { clients.forEach(c => c.clear()); clients.length = 0; });
const prova = (id: number): ProvaConclusao => ({ revisao: revisaoConclusaoObra(id), assinatura: '', verificadaEm: Date.now(),
  evidencia: { estado: 'confirmada', instante: '2026-10-01T12:00:00Z', dataCivil: '2026-10-01' } });
const candidatas: [number, string][] = [[1, ''], [2, '']];

describe('projeção estável de conclusões', () => {
  it('hidrata sem efeito e não descarta outras obras ao invalidar um ID', () => {
    invalidarConclusoes(); const c = cliente();
    c.setQueryData(['kanbanConclusao', 10, 1], prova(1)); c.setQueryData(['kanbanConclusao', 10, 2], prova(2));
    const publicadas = capturarProvasConclusoes(c, 10);
    expect(projetarProvasConclusoes(c, 10, candidatas, publicadas).conclusoes.size).toBe(2);
    invalidarConclusoes(999);
    expect(projetarProvasConclusoes(c, 10, candidatas, publicadas).conclusoes.size).toBe(2);
    invalidarConclusoes(1);
    expect([...projetarProvasConclusoes(c, 10, candidatas, publicadas).conclusoes.keys()]).toEqual([2]);
    invalidarConclusoes();
    expect(projetarProvasConclusoes(c, 10, candidatas, publicadas).conclusoes.size).toBe(0);
  });
  it('mantém o último lote após GC; TTL exige nova consulta e não renova por navegação', () => {
    invalidarConclusoes(); const c = cliente(), p = prova(1); c.setQueryData(['kanbanConclusao', 10, 1], p);
    const publicadas = capturarProvasConclusoes(c, 10); c.removeQueries({ queryKey: ['kanbanConclusao'] });
    expect(lerProvaConclusao(c, 10, 1, '', publicadas, p.verificadaEm + 1000)).toBe(p);
    expect(lerProvaConclusao(c, 10, 1, '', publicadas, p.verificadaEm + 300_001)).toBeUndefined();
    expect(projetarProvasConclusoes(c, 10, candidatas, publicadas).conclusoes.get(1)).toBe('2026-10-01');
    expect(lerProvaConclusao(c, 20, 1, '')).toBeUndefined();
    expect(projetarProvasConclusoes(c, 10, [[1, 'outro ciclo']], publicadas).conclusoes.size).toBe(0);
  });
  it('descarta prova na saída/reentrada mesmo sem dataFimReal ou histórico de evento em tempo real', () => {
    invalidarConclusoes(); const c = cliente(), ciclos = new CiclosConclusoes(10);
    const obra: ObraKanbanCard = { id: 1, clienteNome: 'Teste', categoria: 'Residencial', quantidadePaineis: 1, status: 'Concluido', dataFimEstimada: null };
    const invalidar = (id: number) => { invalidarConclusoes(id); c.removeQueries({ queryKey: ['kanbanConclusao', 10, id] }); };
    ciclos.atualizar([obra], invalidar); c.setQueryData(['kanbanConclusao', 10, 1], prova(1));
    const publicadas = capturarProvasConclusoes(c, 10);
    ciclos.atualizar([{ ...obra, status: 'EmAndamento' }], invalidar); ciclos.atualizar([obra], invalidar);
    expect(projetarProvasConclusoes(c, 10, [[1, '']], publicadas).conclusoes.size).toBe(0);
  });
  it('não reutiliza uma prova explicitamente invalidada ou cujo refetch falhou', async () => {
    invalidarConclusoes(); const c = cliente(), key = ['kanbanConclusao', 10, 1]; c.setQueryData(key, prova(1));
    const publicadas = capturarProvasConclusoes(c, 10);
    await c.invalidateQueries({ queryKey: key, refetchType: 'none' });
    expect(projetarProvasConclusoes(c, 10, [[1, '']], publicadas).conclusoes.size).toBe(0);
    await expect(c.fetchQuery({ queryKey: key, queryFn: () => Promise.reject(new Error('Falha')) })).rejects.toThrow('Falha');
    expect(lerProvaConclusao(c, 10, 1, '', publicadas)).toBeUndefined();
    expect(projetarProvasConclusoes(c, 10, [[1, '']], publicadas).conclusoes.size).toBe(0);
  });
});

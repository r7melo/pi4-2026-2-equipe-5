import { afterEach, expect, it, vi } from 'vitest';
import type { Programacao } from '@/shared/types/programacoes';
const { estado } = vi.hoisted(() => ({ estado: {
  obras: [] as { id: number; status: string }[],
  programacoes: [] as Programacao[],
  instaladores: [] as { id: number; nome: string }[],
} }));
vi.mock('./obras', () => ({ obterObrasArmazenadas: () => estado.obras, salvarObrasArmazenadas: vi.fn() }));
vi.mock('./programacoes', () => ({ obterProgramacoesArmazenadas: () => estado.programacoes }));
vi.mock('./operacoesGestao', () => ({ instaladoresEfetivos: () => estado.instaladores }));
vi.mock('../core/estadoCenario', () => ({ salvarDadosCenario: vi.fn() }));
import { disponibilidadeTemporal } from './equipesTemporais';

// Referência congelada da consulta anterior; a comparação exige a mesma ordem e multiplicidade.
function referencia(inicio: string, fim: string) {
  const concluidas = new Set(estado.obras.filter(o => o.status === 'Concluido').map(o => Number(o.id)));
  const progs = estado.programacoes.filter(p => !concluidas.has(Number(p.obraId)));
  return estado.instaladores.map(i => {
    const ocupacoes = progs.flatMap(p => p.equipe.integrantes
      .filter(m => m.usuarioId === i.id && m.dataEntrada <= fim && m.dataSaida >= inicio)
      .map(m => ({ obraId: p.obraId, dataInicio: m.dataEntrada, dataFim: m.dataSaida })));
    return { usuarioId: i.id, nome: i.nome, ocupado: ocupacoes.length > 0, ocupacoes };
  });
}
function programacao(id: number, obraId: number, usuarioIds: number[], entrada = '2026-12-07', saida = '2026-12-11'): Programacao {
  return { id, obraId, prioridade: 1, dataInicio: entrada, dataFim: saida, equipe: {
    pessoasPrevistas: 2, pessoasAlocadas: usuarioIds.length, pessoasFaltantes: 0, pessoaDia: 5,
    integrantes: usuarioIds.map(usuarioId => ({ usuarioId, nome: `Pessoa ${usuarioId}`, dataEntrada: entrada, dataSaida: saida })),
  } };
}
afterEach(() => { estado.obras = []; estado.programacoes = []; estado.instaladores = []; });

it('preserva limites inclusivos, participações, ordem e obras concluídas na consulta anterior', () => {
  estado.instaladores = [{ id: 7, nome: 'Primeiro' }, { id: 2, nome: 'Segundo' }, { id: 9, nome: 'Livre' }];
  estado.obras = [{ id: 11, status: 'Separado' }, { id: 12, status: 'Concluido' }, { id: 13, status: 'EmAndamento' }];
  estado.programacoes = [programacao(3, 13, [2, 7]), programacao(1, 11, [7, 2]), programacao(2, 12, [9, 7]),
    programacao(4, 14, [2, 99], '2026-12-11', '2026-12-18'), programacao(5, 11, [], '2026-12-01', '2026-12-04')];
  for (const [inicio, fim] of [['2026-12-07', '2026-12-07'], ['2026-12-11', '2026-12-11'], ['2026-12-12', '2026-12-18'], ['2020-01-01', '2026-12-31'], ['2027-01-01', '2027-01-02']]) {
    expect(disponibilidadeTemporal(inicio, fim)).toEqual(referencia(inicio, fim));
  }
});

it('reflete edição, exclusão, conclusão e novos instaladores sem compartilhar respostas', () => {
  estado.instaladores = [{ id: 2, nome: 'Atual' }];
  estado.obras = [{ id: 11, status: 'Separado' }];
  estado.programacoes = [programacao(1, 11, [2])];
  const resposta = disponibilidadeTemporal('2026-12-07', '2026-12-11');
  resposta[0].ocupacoes[0].dataInicio = '2000-01-01'; resposta[0].nome = 'Externo';
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-11')).toEqual(referencia('2026-12-07', '2026-12-11'));
  estado.programacoes[0].equipe.integrantes[0].dataEntrada = '2026-12-10';
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-09')[0].ocupado).toBe(false);
  estado.obras[0].status = 'Concluido';
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-11')[0].ocupacoes).toEqual([]);
  estado.instaladores.push({ id: 7, nome: 'Novo' }); estado.programacoes = [];
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-11')).toEqual(referencia('2026-12-07', '2026-12-11'));
});

it('mantém todas as ocupações sobrepostas e a equivalência em uma massa de dez mil programações', () => {
  estado.instaladores = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, nome: `Instalador ${i + 1}` }));
  estado.obras = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, status: i % 7 === 0 ? 'Concluido' : 'Separado' }));
  estado.programacoes = estado.obras.map((o, i) => programacao(i + 1, o.id, [i % 100 + 1, (i + 1) % 100 + 1]));
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-11')).toEqual(referencia('2026-12-07', '2026-12-11'));
  estado.instaladores = [];
  expect(disponibilidadeTemporal('2026-12-07', '2026-12-11')).toEqual([]);
});

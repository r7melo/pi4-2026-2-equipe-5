import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ObraCard } from '@/shared/types/obras';
import type { Programacao } from '@/shared/types/programacoes';
const cenario = vi.hoisted(() => ({ obras: [] as ObraCard[], programacoes: [] as Programacao[] }));
vi.mock('./obras', () => ({ obterObrasArmazenadas: () => cenario.obras, salvarObrasArmazenadas: vi.fn() }));
vi.mock('./programacoes', () => ({ obterProgramacoesArmazenadas: () => cenario.programacoes }));
vi.mock('./operacoesGestao', () => ({ instaladoresEfetivos: () => [] }));
vi.mock('../core/estadoCenario', () => ({ salvarDadosCenario: vi.fn() }));
import { criarProgramacaoTemporal } from './equipesTemporais';
describe('programação pós-obra no mock', () => {
  beforeEach(() => {
    cenario.obras = [{ id: 1, clienteNome: 'Teste', status: 'Concluido', subStatusPosObra: 'Assistencia', quantidadePaineis: 18, categoria: null, dataFimEstimada: null }];
    cenario.programacoes = [];
  });
  it('aceita assistência ativa com o mesmo payload aceito pela API', () => {
    expect(criarProgramacaoTemporal({ obraId: 1, dataInicio: '2027-01-04', pessoasPrevistas: 1 })).toMatchObject({ obraId: 1, dataInicio: '2027-01-04', dataFim: '2027-01-05' });
    expect(cenario.programacoes).toHaveLength(1);
  });
  it.each(['AssistenciaConcluida', null] as const)('não programa conclusão sem assistência ativa: %s', subStatus => {
    cenario.obras[0].subStatusPosObra = subStatus;
    expect(() => criarProgramacaoTemporal({ obraId: 1, dataInicio: '2027-01-04', pessoasPrevistas: 1 })).toThrow();
    expect(cenario.programacoes).toHaveLength(0);
  });
});

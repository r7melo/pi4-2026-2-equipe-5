import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/shared/api/api';
import { alterarEquipeTemporal } from './equipeTemporal';

vi.mock('@/shared/api/api', () => ({ api: { post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
const equipe = { pessoasPrevistas: 1, pessoasAlocadas: 1, pessoasFaltantes: 0, pessoaDia: 3,
  integrantes: [{ usuarioId: 10, nome: 'Ana', dataEntrada: '2026-12-01', dataSaida: '2026-12-03' }] };
const aviso = { usuarioId: 10, nome: 'Ana', obraConflitanteId: 999, obraConflitanteNome: 'Cliente externo', dataInicio: '2026-12-01', dataFim: '2026-12-03' };
const alteracao = { tipo: 'incluir' as const, usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' };
describe('avisos de conflito na alteração de equipes', () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(['incluir', 'datas'] as const)('preserva os avisos da resposta ao %s', async tipo => {
    const resposta = { ...equipe, avisosConflito: [aviso] };
    vi.mocked(api.post).mockResolvedValue({ data: resposta });
    vi.mocked(api.patch).mockResolvedValue({ data: resposta });
    expect(await alterarEquipeTemporal(1, { ...alteracao, tipo }, 1)).toEqual(resposta);
  });
  it.each([undefined, null, []])('aceita avisos omitidos, nulos ou vazios: %s', async avisosConflito => {
    vi.mocked(api.post).mockResolvedValue({ data: { ...equipe, avisosConflito } });
    expect((await alterarEquipeTemporal(1, alteracao, 1)).avisosConflito).toEqual(avisosConflito);
  });
  it.each([
    { usuarioId: 0 }, { obraConflitanteId: -1 }, { nome: ' ' }, { obraConflitanteNome: 5 },
    { dataInicio: '2026-02-30' }, { dataInicio: '2026-12-04' }, { dataFim: null },
  ])('recusa aviso malformado: %j', async invalido => {
    vi.mocked(api.post).mockResolvedValue({ data: { ...equipe, avisosConflito: [{ ...aviso, ...invalido }] } });
    await expect(alterarEquipeTemporal(1, alteracao, 1)).rejects.toThrow();
  });
});

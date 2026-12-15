import { expect, it } from 'vitest';
import { gerarDadosCenario } from './gerarCenario';
import { gerarCatalogoProdutos } from './produtos';
import { compactarCenario, descompactarCenario } from '../core/persistenciaCenario';
import { cenarioSchema } from '../core/contratosCenario';
import { validarProgramacoes } from '@/shared/lib/validarProgramacoes';
import { diaUtilCivil, diasUteisCivis } from '@/shared/lib/datas/civil';
import { COLUNAS_QUADRO_KANBAN, resolverColunaKanban } from '@/shared/constants/kanbanStatus';
import type { ObraCard, ObraDetalhe } from '@/shared/types/obras';

it.each([['2026-12-11', 200, 200], ['2026-12-12', 200, 200], ['2026-12-11', 20, 20], ['2026-12-12', 20, 20]] as const)('gera 200 obras naturais na base %s com %i usuários e %i clientes, sem dupla alocação', (base, usuarios, clientes) => {
  const volume = { obras: 200, clientes, usuarios, produtos: 200 };
  const dados = gerarDadosCenario(base, volume);
  expect(gerarDadosCenario(base, volume)).toEqual(dados);
  expect(cenarioSchema.safeParse({ versao: 1, massa: 3, geracao: crypto.randomUUID(), revisao: 0, dataBase: base, dados }).success).toBe(true);
  const obras = JSON.parse(dados.mock_obras_v3) as ObraCard[];
  const detalhes = JSON.parse(dados.mock_detalhes_v1) as Record<number, ObraDetalhe>;
  const programacoes = validarProgramacoes(JSON.parse(dados.mock_programacoes_v4));
  const gestao = JSON.parse(dados.mock_gestao_usuarios_v1);
  expect(obras).toHaveLength(200); expect(programacoes).toHaveLength(200);
  expect(JSON.parse(dados.mock_clientes_v1)).toHaveLength(clientes);
  expect(new Set([1, 2, 3, 4, ...gestao.novos.map((u: { id: number }) => u.id)]).size).toBe(usuarios);
  expect(gerarCatalogoProdutos(volume.produtos)).toHaveLength(200);
  expect(new Set(programacoes.map(p => p.duracaoEstimadaDias)).size).toBeGreaterThanOrEqual(5);
  expect(new Set(programacoes.map(p => p.dataInicio.slice(0, 7))).size).toBeGreaterThan(12);
  for (const coluna of COLUNAS_QUADRO_KANBAN) expect(obras.some(o => resolverColunaKanban(o) === coluna.id)).toBe(true);
  const hojeUtil = '2026-12-11';
  const anteriores = new Map<number, string>();
  let fimMaisTardio = '', paralelas = false;
  for (const p of programacoes.toSorted((a, b) => a.dataInicio.localeCompare(b.dataInicio))) {
    expect(p.dataInicio >= '2025-01-01' && p.dataFim <= '2026-12-31').toBe(true);
    expect(diaUtilCivil(p.dataInicio) && diaUtilCivil(p.dataFim)).toBe(true);
    expect(p.duracaoEstimadaDias).toBe(diasUteisCivis(p.dataInicio, p.dataFim));
    expect(p.duracaoEstimadaDias).toBeGreaterThanOrEqual(2); expect(p.duracaoEstimadaDias).toBeLessThanOrEqual(15);
    const obra = obras.find(o => o.id === p.obraId)!;
    expect(Math.ceil(obra.quantidadePaineis! / 9)).toBe(p.duracaoEstimadaDias);
    if (obra.status === 'Concluido') expect(p.dataFim < hojeUtil).toBe(true);
    else if (obra.status === 'EmAndamento') expect(p.dataInicio <= hojeUtil && p.dataFim >= hojeUtil).toBe(true);
    else expect(p.dataInicio > hojeUtil).toBe(true);
    expect(detalhes[p.obraId].dataFimEstimada).toBe(p.dataFim);
    if (p.dataInicio <= fimMaisTardio) paralelas = true;
    if (p.dataFim > fimMaisTardio) fimMaisTardio = p.dataFim;
    for (const vinculo of p.equipe.integrantes) {
      expect((anteriores.get(vinculo.usuarioId) ?? '') < vinculo.dataEntrada).toBe(true);
      expect(vinculo.dataEntrada).toBe(p.dataInicio); expect(vinculo.dataSaida).toBe(p.dataFim);
      anteriores.set(vinculo.usuarioId, vinculo.dataSaida);
    }
  }
  expect(paralelas).toBe(true);
  const json = JSON.stringify({ versao: 1, massa: 3, geracao: crypto.randomUUID(), revisao: 0, dataBase: base, dados });
  const persistido = compactarCenario(json);
  expect(descompactarCenario(persistido)).toBe(json);
  expect(persistido.length * 2).toBeLessThan(5 * 1024 * 1024);
});

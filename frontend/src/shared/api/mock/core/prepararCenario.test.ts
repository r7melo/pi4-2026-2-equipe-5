import { expect, it, vi, afterEach } from 'vitest';
import { prepararCenario } from './prepararCenario';
import { prepararCenarioSemBloquear } from './prepararCenarioSemBloquear';
import { compactarCenario, descompactarCenario } from './persistenciaCenario';
import { gerarDadosCenario } from '../dados/gerarCenario';

// Testa preparação e persistência; a massa de 10 mil tem uma suíte própria.
vi.mock('../dados/volumeCenario', async importar => ({
  ...await importar<typeof import('../dados/volumeCenario')>(),
  VOLUME_CENARIO: { obras: 200, clientes: 200, usuarios: 200, produtos: 200 },
}));

afterEach(() => vi.unstubAllGlobals());
const pedido = { tipo: 'novo', dataBase: '2026-12-11', geracao: '00000000-0000-4000-8000-000000000001' } as const;
it('preparação mantém todos os dados, metadados e formato persistido', async () => {
  const { estado, raw } = await prepararCenarioSemBloquear(pedido);
  expect(estado.dados).toEqual(gerarDadosCenario(pedido.dataBase));
  expect(estado.dados).not.toHaveProperty('mock_homologacoes_v1');
  expect(JSON.parse(descompactarCenario(raw))).toEqual(estado);
  expect(prepararCenario({ tipo: 'ler', raw })).toEqual({ estado, raw });
  expect(() => prepararCenario({ tipo: 'ler', raw: 'danificado' })).toThrow();
  expect(prepararCenario({ tipo: 'salvar', estado }).raw).toBe(raw);
  const danificado = { ...estado, dados: { ...estado.dados, mock_programacoes_v4: '{}' } };
  expect(() => prepararCenario({ tipo: 'salvar', estado: danificado })).toThrow();
});
it('abre o acervo existente sem homologações e preserva cadastros, revisão e sessão', () => {
  const original = prepararCenario(pedido).estado;
  const antigo = { ...original, revisao: 9, dados: { ...original.dados, mock_homologacoes_v1: '{colecao retirada}' } };
  const leitura = prepararCenario({ tipo: 'ler', raw: compactarCenario(JSON.stringify(antigo)) });
  expect(leitura.estado).toEqual({ ...original, revisao: 9 });
  expect(antigo.dados).toHaveProperty('mock_homologacoes_v1');
  const gravado = prepararCenario({ tipo: 'salvar', estado: leitura.estado });
  expect(JSON.parse(descompactarCenario(gravado.raw))).toEqual(leitura.estado);
  expect(gravado.estado.dados).not.toHaveProperty('mock_homologacoes_v1');
});
it('erro no worker rejeita a preparação e encerra o worker', async () => {
  const terminar = vi.fn();
  class WorkerComFalha {
    onerror?: () => void;
    postMessage() { queueMicrotask(() => this.onerror?.()); }
    terminate = terminar;
  }
  vi.stubGlobal('Worker', WorkerComFalha);
  await expect(prepararCenarioSemBloquear({ ...pedido })).rejects.toThrow('Não foi possível');
  expect(terminar).toHaveBeenCalledOnce();
});

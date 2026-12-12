import { afterEach, expect, it, vi } from 'vitest';
const { preparar } = vi.hoisted(() => ({ preparar: vi.fn() }));
vi.mock('./prepararCenarioSemBloquear', () => ({ prepararCenarioSemBloquear: preparar }));
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); preparar.mockReset(); });

it('descarta hidratação ultrapassada, compartilha leitura em voo e confirma a fonte atual', async () => {
  let raw = 'imagem1';
  vi.stubGlobal('localStorage', { getItem: () => raw });
  const fila: Array<{ raw: string; resolve: (resultado: unknown) => void }> = [];
  preparar.mockImplementation((pedido: { raw: string }) => new Promise(resolve => fila.push({ raw: pedido.raw, resolve })));
  const { prepararLeituraCenario, lerCenario } = await import('./estadoCenario');
  const a = prepararLeituraCenario(), b = prepararLeituraCenario();
  expect(fila).toHaveLength(1);
  raw = 'imagem2';
  const estado = (geracao: string) => ({ versao: 1, massa: 3, geracao, dataBase: '2026-12-11', revisao: 0, dados: {} });
  fila[0].resolve({ estado: estado('antiga'), raw: 'imagem1' });
  await vi.waitFor(() => expect(fila).toHaveLength(2));
  expect(fila[1].raw).toBe('imagem2');
  fila[1].resolve({ estado: estado('atual'), raw });
  await Promise.all([a, b]);
  expect(lerCenario().geracao).toBe('atual');
  expect(Object.isFrozen(lerCenario().dados)).toBe(true);
  await prepararLeituraCenario();expect(preparar).toHaveBeenCalledTimes(2);
});

it('falha da fonte atual não substitui o cache e preserva o erro de corrupção', async () => {
  vi.stubGlobal('localStorage', { getItem: () => 'danificado' });
  preparar.mockRejectedValue(new Error('worker recusou'));
  const { prepararLeituraCenario } = await import('./estadoCenario');
  await expect(prepararLeituraCenario()).rejects.toThrow('danificados');
});

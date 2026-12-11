import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarIntencaoGaveta } from './intencaoGaveta';

afterEach(() => vi.useRealTimers());
describe('intenção de abrir a gaveta', () => {
  it('ignora passagem rápida e inicia foco imediatamente, sem duplicar a mesma intenção', async () => {
    vi.useFakeTimers();
    const ler = vi.fn(async () => {}), controle = criarIntencaoGaveta(() => [ler], () => true);
    controle.solicitar(1); await vi.advanceTimersByTimeAsync(60); controle.solicitar(null);
    await vi.advanceTimersByTimeAsync(200); expect(ler).not.toHaveBeenCalled();
    controle.solicitar(1); controle.solicitar(1, true); await vi.advanceTimersByTimeAsync(0);
    controle.solicitar(1, true); expect(ler).toHaveBeenCalledTimes(1); controle.destruir();
  });

  it('mantém só o último card e abandona as etapas ainda não iniciadas do anterior', async () => {
    vi.useFakeTimers();
    const chamados: number[] = [], liberar: Array<() => void> = [];
    const controle = criarIntencaoGaveta(id => Array.from({ length: 4 }, () => () => {
      chamados.push(id); return new Promise<void>(r => liberar.push(r));
    }), () => true);
    controle.solicitar(1, true); expect(chamados).toEqual([1, 1]);
    controle.solicitar(2, true); controle.solicitar(3, true); liberar.splice(0).forEach(r => r());
    await vi.advanceTimersByTimeAsync(0); expect(chamados).toEqual([1, 1, 3, 3]);
    controle.destruir(); liberar.splice(0).forEach(r => r()); await vi.advanceTimersByTimeAsync(0);
    expect(chamados).toHaveLength(4);
  });

  it('descarta timers e etapas pendentes ao perder a sessão ou desmontar', async () => {
    vi.useFakeTimers(); let vigente = true;
    const ler = vi.fn(async () => {}), controle = criarIntencaoGaveta(() => [ler], () => vigente);
    controle.solicitar(1); vigente = false; await vi.advanceTimersByTimeAsync(200); expect(ler).not.toHaveBeenCalled();
    vigente = true; controle.solicitar(2); controle.destruir(); await vi.advanceTimersByTimeAsync(200); expect(ler).not.toHaveBeenCalled();
  });
});

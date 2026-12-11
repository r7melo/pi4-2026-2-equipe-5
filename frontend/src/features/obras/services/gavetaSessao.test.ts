import { afterEach, beforeEach, expect, it } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import { api } from '@/shared/api/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { capturarSessaoOperacional } from '@/shared/lib/sessaoOperacao';
import { buscarObra, listarHistorico } from './obras';
const usuario = { id: 1, nome: 'QA', email: 'qa@example.invalid', perfil: { id: 1, nomePerfil: 'Administrador' as const, permissoes: [] } };
let mock: MockAdapter;
beforeEach(() => { useAuthStore.getState().login('A', usuario, '2099-01-01T00:00:00Z'); mock = new MockAdapter(api); });
afterEach(() => { mock.restore(); useAuthStore.getState().logout(); });
for (const recurso of ['detalhe', 'historico'] as const) {
  const ler = recurso === 'detalhe' ? buscarObra : listarHistorico;
  const caminho = recurso === 'detalhe' ? '/obras/1' : '/obras/1/historico';
  it.each([200, 401, 403])(`${recurso}: resposta tardia %s não publica nem encerra a sessão seguinte`, async status => {
    mock.onGet(caminho).reply(() => {
      useAuthStore.getState().login('B', { ...usuario, id: 2 }, '2099-01-01T00:00:00Z');
      return [status, recurso === 'detalhe' ? { id: 1 } : []];
    });
    const sessao = capturarSessaoOperacional(), signal = new AbortController().signal;
    await expect(ler(1, { sessao, signal })).rejects.toBeDefined();
    expect(useAuthStore.getState().token).toBe('B');
    expect(mock.history.get[0]).toMatchObject({ sessao403: sessao, politica401: 'sessao', signal, timeout: 15000 });
  });
  it(`${recurso}: sessão encerrada não inicia o GET`, async () => {
    const sessao = capturarSessaoOperacional(); useAuthStore.getState().logout();
    await expect(ler(1, { sessao })).rejects.toBeDefined(); expect(mock.history.get).toHaveLength(0);
  });
}

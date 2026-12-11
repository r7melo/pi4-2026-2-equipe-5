import { afterEach, beforeEach, expect, it } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import { api } from '@/shared/api/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { capturarSessaoOperacional } from '@/shared/lib/sessaoOperacao';
import { listarObras } from './obras';
const usuario = { id: 1, nome: 'Teste', email: 'teste@example.invalid', perfil: { id: 1, nomePerfil: 'Administrador' as const, permissoes: [] } };
let mock: MockAdapter;
beforeEach(() => { useAuthStore.getState().login('A', usuario, '2099-01-01T00:00:00Z'); mock = new MockAdapter(api); });
afterEach(() => { mock.restore(); useAuthStore.getState().logout(); });
it.each([401,403,200])('resposta tardia %s de A não encerra nem publica na sessão B', async status => {
 mock.onGet('/obras').reply(() => { useAuthStore.getState().login('B', {...usuario,id:2}, '2099-01-01T00:00:00Z'); return [status,{page:1,pageSize:200,total:0,itens:[]}]; });
 const sessao = capturarSessaoOperacional();
 await expect(listarObras({page:1,pageSize:200},{sessao,signal:new AbortController().signal})).rejects.toBeDefined();
 expect(useAuthStore.getState().token).toBe('B');
 expect(mock.history.get[0]).toMatchObject({sessao403:sessao,politica401:'sessao'});
});

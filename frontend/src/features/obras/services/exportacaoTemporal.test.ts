import { afterEach, expect, it } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { api } from '@/shared/api/api';
import { consultarDadosInstalacao } from './exportacaoInstalacao';

const original = api.defaults.adapter;
afterEach(() => { api.defaults.adapter = original; });
it.each([
  { caso: 'com equipe temporal', equipe: { pessoasPrevistas: 3, pessoasAlocadas: 0, pessoasFaltantes: 3, pessoaDia: 0, integrantes: [] }, nomeEquipe: '0/3 pessoas vinculadas' },
  { caso: 'com dados antigos de equipe fixa', equipe: undefined, nomeEquipe: null },
])('exportação $caso dispensa cadastro fixo', async ({ equipe, nomeEquipe }) => {
  const caminhos: string[] = [];
  const respostas: Record<string, unknown> = {
    '/obras/301': { id: 301, cliente: { nome: 'Cliente' }, endereco: 'Rua A', descricao: 'Instalar' },
    '/obras/301/materiais': [{ id: 501, produtoNome: 'Painel Solar 550W', quantidade: 3, unidade: 'un' }],
    '/programacoes': [{ id: 601, obraId: 301, dataInicio: '2026-11-23', dataFim: '2026-11-25',
      equipeId: 7, equipe }],
  };
  const adapter: AxiosAdapter = async config => {
    const url = config.url ?? '';
    caminhos.push(url);
    if (!(url in respostas)) throw new Error('Consulta inesperada: '+url);
    return { data: respostas[url], status: 200, statusText: 'OK', headers: {}, config };
  };
  api.defaults.adapter = adapter;
  if (!equipe) {
    await expect(consultarDadosInstalacao(301)).rejects.toThrow();
    expect(caminhos).not.toContain('/equipes');
    return;
  }
  const dados = await consultarDadosInstalacao(301);
  expect(caminhos.sort()).toEqual(['/obras/301', '/obras/301/materiais', '/programacoes'].sort());
  expect(dados.programacoes[0].nomeEquipe).toBe(nomeEquipe);
  expect(dados.programacoes[0]).not.toHaveProperty('equipeId');
  expect(dados.materiais[0].nome).toBe('Painel Solar 550W');
});

it.each(['nome', 'descricao', 'tipo'])('rejeita material legado identificado somente por %s', async campo => {
  api.defaults.adapter = async config => ({
    data: config.url?.endsWith('/materiais') ? [{ id: 501, [campo]: 'Material antigo' }]
      : config.url === '/programacoes' ? [] : { id: 301, cliente: { nome: 'Cliente' } },
    status: 200, statusText: 'OK', headers: {}, config,
  });
  await expect(consultarDadosInstalacao(301)).rejects.toThrow();
});

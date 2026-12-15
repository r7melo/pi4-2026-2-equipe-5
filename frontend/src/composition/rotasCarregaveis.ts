import { lazy, type ComponentType } from 'react';
import { carregarPaginaEquipes } from './carregarCronograma';
import type { NomePerfil } from '@/shared/types/autorizacao';

function pagina(carregarModulo: () => Promise<{ default: ComponentType }>) {
  let promessa: ReturnType<typeof carregarModulo> | undefined;
  const carregar = () => promessa ??= carregarModulo().catch(erro => { promessa = undefined; throw erro; });
  return { Componente: lazy(carregar), carregar };
}

// Os mesmos imports servem ao lazy e ao preparo: não há telas montadas em segundo plano.
export const paginas = {
  // As telas de erro usam Sidebar; carregá-las no login anteciparia o layout privado.
  semPermissao: pagina(() => import('@/features/auth/pages/SemPermissao')),
  naoEncontrada: pagina(() => import('@/features/auth/pages/PaginaNaoEncontrada')),
  layout: pagina(() => import('@/shared/layouts/DashboardLayout')),
  kanban: pagina(() => import('./RotasOperacionais').then(m => ({ default: m.Kanban }))),
  equipes: pagina(() => Promise.all([import('./RotasOperacionais'), carregarPaginaEquipes()]).then(([m]) => ({ default: m.Equipes }))),
  configuracoes: pagina(() => import('@/features/auth/pages/Configuracoes')),
  esqueciSenha: pagina(() => import('@/features/auth/pages/EsqueciSenha')),
  redefinirSenha: pagina(() => import('@/features/auth/pages/RedefinirSenha')),
  cadastrarObra: pagina(() => import('@/features/obras/pages/CadastrarObra')),
  homologacao: pagina(() => import('@/features/homologacao/pages/AndamentoHomologacao')),
  instalador: pagina(() => import('@/features/instalador/pages/LinkInstaladores')),
  detalheObra: pagina(() => import('@/features/obras/pages/DetalheObra')),
  materiaisObra: pagina(() => import('@/features/materiais/pages/MateriaisObra')),
  relatorios: pagina(() => import('./RotasRelatorios').then(m => ({ default: m.Relatorios }))),
  financeiro: pagina(() => import('@/features/financeiro/pages/Financeiro')),
  produtos: pagina(() => import('@/features/produtos/pages/Produtos')),
  clientes: pagina(() => import('@/features/clientes/pages/Clientes')),
  cronogramaPublico: pagina(() => import('@/features/cronograma/pages/CronogramaPublico')),
  usuarios: pagina(() => import('./RotasUsuarios').then(m => ({ default: m.Usuarios }))),
  cadastroUsuario: pagina(() => import('./RotasUsuarios').then(m => ({ default: m.CadastroUsuario }))),
};

export type NomePagina = keyof typeof paginas;
export function paginasDoPerfil(perfil?: NomePerfil): NomePagina[] {
  if (perfil === 'InstaladorCampo') return ['layout', 'instalador', 'configuracoes'];
  if (!perfil || !['Administrador', 'Engenharia', 'Financeiro'].includes(perfil)) return [];
  const comuns: NomePagina[] = ['layout', 'kanban', 'equipes', 'detalheObra', 'materiaisObra', 'configuracoes'];
  if (perfil === 'Administrador' || perfil === 'Engenharia') comuns.push('clientes', 'cadastrarObra', 'homologacao');
  if (perfil === 'Administrador' || perfil === 'Financeiro') comuns.push('financeiro', 'produtos', 'relatorios');
  if (perfil === 'Administrador') comuns.push('usuarios', 'cadastroUsuario');
  return comuns;
}

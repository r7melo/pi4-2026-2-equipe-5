import { Fragment, type ReactNode } from "react";
import { RegiaoCarregamento } from '@/shared/components/feedback/RegiaoCarregamento';
import type { AplicacaoProps } from "@/shared/types/demonstracao";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Login from "@/features/auth/pages/Login";
import { resolverTituloRota } from "@/shared/lib/rotasSessao";
import { statusHttp } from "@/shared/lib/sessaoOperacao";
import { paginas } from '@/composition/rotasCarregaveis';
import { PrepararPaginas } from '@/composition/PrepararPaginas';
import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { PortalAvisos } from "@/shared/components/feedback/PortalAvisos";
import { ReloadPrompt } from "@/shared/components/pwa/ReloadPrompt";
import ProtectedRoute from "@/features/auth/components/ProtectedRoute";
import { useThemeStore, aplicarTemaNoDOM } from "@/shared/stores/useThemeStore";
import SessionLifecycleSentinel from "@/features/auth/components/SessionLifecycleSentinel";
import { ApiModeSwitcher } from "@/shared/components/dev/ApiModeSwitcher";
import { RastreadorHistoricoNavegacao } from "@/shared/hooks/useVoltarSeguro";
import { TooltipProvider } from "@/shared/components/shadcn/tooltip";
import { AmbienteTemporal } from "@/composition/AmbienteTemporal";
import { RegiaoTemporal } from "@/shared/components/feedback/RegiaoTemporal";

const { Componente: DashboardLayout } = paginas.layout;
const { Componente: SemPermissao } = paginas.semPermissao;
const { Componente: PaginaNaoEncontrada } = paginas.naoEncontrada;
const { Componente: Kanban } = paginas.kanban;
const { Componente: Equipes } = paginas.equipes;
const { Componente: Configuracoes } = paginas.configuracoes;
const { Componente: EsqueciSenha } = paginas.esqueciSenha;
const { Componente: RedefinirSenha } = paginas.redefinirSenha;
const { Componente: CadastrarObra } = paginas.cadastrarObra;
const { Componente: AndamentoHomologacao } = paginas.homologacao;
const { Componente: LinkInstaladores } = paginas.instalador;
const { Componente: DetalheObra } = paginas.detalheObra;
const { Componente: MateriaisObra } = paginas.materiaisObra;
const { Componente: Relatorios } = paginas.relatorios;
const { Componente: Financeiro } = paginas.financeiro;
const { Componente: Produtos } = paginas.produtos;
const { Componente: Clientes } = paginas.clientes;
const { Componente: CronogramaPublico } = paginas.cronogramaPublico;
const { Componente: Usuarios } = paginas.usuarios;
const { Componente: CadastroUsuario } = paginas.cadastroUsuario;

// Cada tela carrega seu código ao ser aberta, preservando o layout durante a espera.
function comCarregamento(conteudo: ReactNode) {
  return <RegiaoCarregamento>{conteudo}</RegiaoCarregamento>;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (tentativa, erro) => ![401, 403].includes(statusHttp(erro) ?? 0) && tentativa < 1,
      networkMode: "offlineFirst",
    },
    mutations: {
      networkMode: "offlineFirst",
    },
  },
});

function App({ ambiente: Ambiente = Fragment }: AplicacaoProps) {
  const tema = useThemeStore((s) => s.tema);

  useEffect(() => {
    aplicarTemaNoDOM(tema);
    if (tema !== "system" || typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => aplicarTemaNoDOM("system");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [tema]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delay={250}>
      <PortalAvisos><Toaster richColors closeButton position="top-right" theme={tema} toastOptions={{ className: "avisos-acesso", closeButtonAriaLabel: "Fechar aviso" }} /></PortalAvisos>
      <ReloadPrompt />
      <BrowserRouter>
        <MetadadosRota />
        <PrepararPaginas />
        <RastreadorHistoricoNavegacao />
        <Ambiente>
        <AmbienteTemporal>
        <SessionLifecycleSentinel />
        <Routes>
          {/* Rotas Públicas (sem Sidebar, sem DashboardLayout) */}
          <Route path="/" element={<Login />} />
          <Route path="/login" element={<Login />} />
          <Route path="/esqueci-senha" element={comCarregamento(<EsqueciSenha />)} />
          <Route path="/redefinir-senha" element={comCarregamento(<RedefinirSenha />)} />
          <Route path="/cronograma/compartilhado/:token" element={comCarregamento(<RegiaoTemporal><CronogramaPublico /></RegiaoTemporal>)} />

          <Route element={<ProtectedRoute />}>
            <Route path="/sem-permissao" element={comCarregamento(<SemPermissao />)} />
          </Route>

          {/* Rota Mobile Standalone (layout próprio, sem Sidebar) */}
          <Route element={<ProtectedRoute allowedRoles={["InstaladorCampo"]} />}>
            <Route path="/linkparainstaladores" element={comCarregamento(<RegiaoTemporal><LinkInstaladores /></RegiaoTemporal>)} />
          </Route>

          {/* Rotas Privadas (Protegidas por JWT com DashboardLayout) */}
          <Route element={<ProtectedRoute />}>
            <Route element={comCarregamento(<DashboardLayout />)}>
              {/* Kanban: Visível para Admin, Engenharia e Financeiro */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/kanban" element={comCarregamento(<RegiaoTemporal><Kanban /></RegiaoTemporal>)} />
                <Route path="/configuracoes" element={comCarregamento(<Configuracoes />)} />
              </Route>

              {/* Equipes (Gantt): Visível para Admin, Engenharia e Financeiro */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/equipes" element={comCarregamento(<RegiaoTemporal><Equipes /></RegiaoTemporal>)} />
              </Route>

              {/* Gestão de Obras e Clientes: Apenas Admin e Engenharia */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia"]} />}>
                <Route path="/clientes" element={comCarregamento(<Clientes />)} />
                <Route path="/cadastrarobra" element={comCarregamento(<RegiaoTemporal><CadastrarObra /></RegiaoTemporal>)} />
                <Route path="/acompanharhomologacao" element={comCarregamento(<AndamentoHomologacao />)} />
              </Route>

              {/* Detalhe da Obra: Admin, Engenharia e Financeiro (RF-03/11) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/obras/:id" element={comCarregamento(<RegiaoTemporal><DetalheObra /></RegiaoTemporal>)} />
              </Route>

              {/* Materiais da Obra: Admin, Engenharia e Financeiro (RF-06) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/obras/:id/materiais" element={comCarregamento(<MateriaisObra />)} />
              </Route>

              {/* Cadastro de usuários: apenas Administrador (RF-01) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador"]} />}>
                <Route path="/usuarios" element={comCarregamento(<RegiaoTemporal><Usuarios /></RegiaoTemporal>)} />
                <Route path="/usuarios/novo" element={comCarregamento(<CadastroUsuario />)} />
              </Route>

              {/* Relatórios, Financeiro e Catálogo de Produtos: Admin e Financeiro (RF-14/15/25) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Financeiro"]} />}>
                <Route path="/relatorios" element={comCarregamento(<RegiaoTemporal><Relatorios /></RegiaoTemporal>)} />
                <Route path="/financeiro" element={comCarregamento(<Financeiro />)} />
                <Route path="/produtos" element={comCarregamento(<Produtos />)} />
              </Route>
            </Route>
            <Route path="*" element={comCarregamento(<PaginaNaoEncontrada />)} />
          </Route>
        </Routes>
      </AmbienteTemporal>
      </Ambiente>
      </BrowserRouter>
      {/* Popup de seleção de API após BrowserRouter para preservar skip-link como 1º foco em dev */}
      <ApiModeSwitcher />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function MetadadosRota() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = resolverTituloRota(pathname) + " | ZL Gestão de Obras";
  }, [pathname]);
  return null;
}

export default App;

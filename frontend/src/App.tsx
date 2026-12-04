import { Fragment } from "react";
import type { AplicacaoProps } from "@/shared/types/demonstracao";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Login from "@/features/auth/pages/Login";
import EsqueciSenha from "@/features/auth/pages/EsqueciSenha";
import RedefinirSenha from "@/features/auth/pages/RedefinirSenha";
import Configuracoes from "@/features/auth/pages/Configuracoes";
import SemPermissao from "@/features/auth/pages/SemPermissao";
import PaginaNaoEncontrada from "@/features/auth/pages/PaginaNaoEncontrada";
import { resolverTituloRota } from "@/shared/lib/rotasSessao";
import { statusHttp } from "@/shared/lib/sessaoOperacao";
import { Kanban, Equipes } from "@/composition/RotasOperacionais";
import CadastrarObra from "@/features/obras/pages/CadastrarObra";
import AndamentoHomologacao from "@/features/homologacao/pages/AndamentoHomologacao";
import LinkInstaladores from "@/features/instalador/pages/LinkInstaladores";
import DetalheObra from "@/features/obras/pages/DetalheObra";
import MateriaisObra from "@/features/materiais/pages/MateriaisObra";
import { Relatorios } from "@/composition/RotasRelatorios";
import Financeiro from "@/features/financeiro/pages/Financeiro";
import Produtos from "@/features/produtos/pages/Produtos";
import Clientes from "@/features/clientes/pages/Clientes";
import CronogramaPublico from "@/features/cronograma/pages/CronogramaPublico";
import { Usuarios, CadastroUsuario } from "@/composition/RotasUsuarios";
import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { PortalAvisos } from "@/shared/components/feedback/PortalAvisos";
import { ReloadPrompt } from "@/shared/components/pwa/ReloadPrompt";
import ProtectedRoute from "@/features/auth/components/ProtectedRoute";
import DashboardLayout from "@/shared/layouts/DashboardLayout";
import { useThemeStore, aplicarTemaNoDOM } from "@/shared/stores/useThemeStore";
import SessionLifecycleSentinel from "@/features/auth/components/SessionLifecycleSentinel";
import { ApiModeSwitcher } from "@/shared/components/dev/ApiModeSwitcher";
import { RastreadorHistoricoNavegacao } from "@/shared/hooks/useVoltarSeguro";
import { TooltipProvider } from "@/shared/components/shadcn/tooltip";
import { AmbienteTemporal } from "@/composition/AmbienteTemporal";
import { RegiaoTemporal } from "@/shared/components/feedback/RegiaoTemporal";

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
      <PortalAvisos><Toaster richColors position="top-right" theme={tema} toastOptions={{ className: "avisos-acesso" }} /></PortalAvisos>
      <ReloadPrompt />
      <BrowserRouter>
        <MetadadosRota />
        <RastreadorHistoricoNavegacao />
        <Ambiente>
        <AmbienteTemporal>
        <SessionLifecycleSentinel />
        <Routes>
          {/* Rotas Públicas (sem Sidebar, sem DashboardLayout) */}
          <Route path="/" element={<Login />} />
          <Route path="/login" element={<Login />} />
          <Route path="/esqueci-senha" element={<EsqueciSenha />} />
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route path="/cronograma/compartilhado/:token" element={<RegiaoTemporal><CronogramaPublico /></RegiaoTemporal>} />

          <Route element={<ProtectedRoute />}>
            <Route path="/sem-permissao" element={<SemPermissao />} />
          </Route>

          {/* Rota Mobile Standalone (layout próprio, sem Sidebar) */}
          <Route element={<ProtectedRoute allowedRoles={["InstaladorCampo"]} />}>
            <Route path="/linkparainstaladores" element={<RegiaoTemporal><LinkInstaladores /></RegiaoTemporal>} />
          </Route>

          {/* Rotas Privadas (Protegidas por JWT com DashboardLayout) */}
          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              {/* Kanban: Visível para Admin, Engenharia e Financeiro */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/kanban" element={<RegiaoTemporal><Kanban /></RegiaoTemporal>} />
                <Route path="/configuracoes" element={<Configuracoes />} />
              </Route>

              {/* Equipes (Gantt): Visível para Admin, Engenharia e Financeiro */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/equipes" element={<RegiaoTemporal><Equipes /></RegiaoTemporal>} />
              </Route>

              {/* Gestão de Obras e Clientes: Apenas Admin e Engenharia */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia"]} />}>
                <Route path="/clientes" element={<Clientes />} />
                <Route path="/cadastrarobra" element={<RegiaoTemporal><CadastrarObra /></RegiaoTemporal>} />
                <Route path="/acompanharhomologacao" element={<AndamentoHomologacao />} />
              </Route>

              {/* Detalhe da Obra: Admin, Engenharia e Financeiro (RF-03/11) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/obras/:id" element={<RegiaoTemporal><DetalheObra /></RegiaoTemporal>} />
              </Route>

              {/* Materiais da Obra: Admin, Engenharia e Financeiro (RF-06) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Engenharia", "Financeiro"]} />}>
                <Route path="/obras/:id/materiais" element={<MateriaisObra />} />
              </Route>

              {/* Cadastro de usuários: apenas Administrador (RF-01) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador"]} />}>
                <Route path="/usuarios" element={<RegiaoTemporal><Usuarios /></RegiaoTemporal>} />
                <Route path="/usuarios/novo" element={<CadastroUsuario />} />
              </Route>

              {/* Relatórios, Financeiro e Catálogo de Produtos: Admin e Financeiro (RF-14/15/25) */}
              <Route element={<ProtectedRoute allowedRoles={["Administrador", "Financeiro"]} />}>
                <Route path="/relatorios" element={<RegiaoTemporal><Relatorios /></RegiaoTemporal>} />
                <Route path="/financeiro" element={<Financeiro />} />
                <Route path="/produtos" element={<Produtos />} />
              </Route>
            </Route>
            <Route path="*" element={<PaginaNaoEncontrada />} />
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

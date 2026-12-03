import { useSyncExternalStore } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Package, LogOut, Wrench } from "lucide-react";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/shadcn/tabs";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { PainelInstalacoes } from "../components/PainelInstalacoes";
import { PainelManutencoes } from "../components/PainelManutencoes";
type AbaInstalador = "instalacoes" | "manutencoes";

export default function LinkInstaladores() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useAuthStore(s => s.logout);
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional, capturarSessaoOperacional);
  const abaAtiva: AbaInstalador = searchParams.get("aba") === "manutencoes" ? "manutencoes" : "instalacoes";
  const handleLogout = () => { queryClient.clear(); logout(); void navigate("/login", { replace: true }); };
  const handleTrocarAba = (aba: AbaInstalador) => {
    const next = new URLSearchParams(searchParams);
    if (aba === "manutencoes") next.set("aba", aba); else next.delete("aba");
    setSearchParams(next);
  };
  return (
    <div className="min-h-screen bg-background-app flex justify-center p-0 sm:p-4">

      <div className="w-full max-w-md bg-surface min-h-screen sm:min-h-0 sm:rounded-xl border border-border-subtle flex flex-col relative">

        <header className="bg-surface-subtle border-b border-border-subtle px-4 pt-3.5 pb-3 space-y-2.5 sm:rounded-t-xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Painel do Instalador
            </span>
            <TooltipTexto texto="Sair da conta">
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sair da conta"
                className="h-8 px-2.5 rounded-lg text-xs font-semibold text-muted-foreground hover:text-destructive hover:bg-destructive-light border border-border-subtle transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </TooltipTexto>
          </div>

          <Tabs
            value={abaAtiva}
            onValueChange={(valor) => handleTrocarAba(valor as AbaInstalador)}
          >
            <TabsList
              aria-label="Seções do instalador"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-surface border border-border-subtle w-full"
            >
              <TabsTrigger value="instalacoes" className="h-8">
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Instalações</span>
              </TabsTrigger>
              <TabsTrigger value="manutencoes" className="h-8">
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manutenções</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </header>

        <div key={sessao} className="contents">
          <div className={abaAtiva === "instalacoes" ? "flex flex-1 flex-col" : "hidden"}><PainelInstalacoes ativo={abaAtiva === "instalacoes"} /></div>
          <div className={abaAtiva === "manutencoes" ? "flex flex-1 flex-col" : "hidden"}><PainelManutencoes /></div>
        </div>
      </div>
    </div>
  );
}

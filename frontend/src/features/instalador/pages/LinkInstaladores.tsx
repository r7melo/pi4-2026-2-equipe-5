import { useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { Package, Wrench } from "lucide-react";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/shadcn/tabs";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { PainelInstalacoes } from "../components/PainelInstalacoes";
import { PainelManutencoes } from "../components/PainelManutencoes";
type AbaInstalador = "instalacoes" | "manutencoes";

export default function LinkInstaladores() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional, capturarSessaoOperacional);
  const abaAtiva: AbaInstalador = searchParams.get("aba") === "manutencoes" ? "manutencoes" : "instalacoes";
  const handleTrocarAba = (aba: AbaInstalador) => {
    const next = new URLSearchParams(searchParams);
    if (aba === "manutencoes") next.set("aba", aba); else next.delete("aba");
    setSearchParams(next);
  };
  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-background-app">
      <PageHeader title="Painel do instalador" />
      <div className="px-4 sm:px-6 py-3 border-b border-border-subtle bg-surface shrink-0">
        <Tabs
          className="w-full sm:w-fit"
          value={abaAtiva}
          onValueChange={(valor) => handleTrocarAba(valor as AbaInstalador)}
        >
          <TabsList
            aria-label="Seções do instalador"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-surface border border-border-subtle w-full sm:w-auto sm:inline-grid sm:min-w-72"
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
      </div>

      <div key={sessao} className="contents">
        <div className={abaAtiva === "instalacoes" ? "flex flex-1 flex-col min-h-0 overflow-y-auto custom-scrollbar" : "hidden"}><PainelInstalacoes ativo={abaAtiva === "instalacoes"} /></div>
        <div className={abaAtiva === "manutencoes" ? "flex-1 min-h-0 overflow-y-auto custom-scrollbar" : "hidden"}><PainelManutencoes /></div>
      </div>
    </div>
  );
}

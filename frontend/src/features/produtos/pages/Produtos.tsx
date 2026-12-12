import { useEffect, useRef, useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import PageHeader from "@/shared/components/ui/PageHeader";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import type { Produto } from "@/shared/types/produtos";
import { useFiltrosProdutos } from "../hooks/useFiltrosProdutos";
import { ModalProduto } from "../components/ModalProduto";
import { ControlesProdutos } from "../components/ControlesProdutos";
import { ListaProdutos } from "../components/ListaProdutos";
import { ConfirmarStatusProduto } from "../components/ConfirmarStatusProduto";
import type { DialogoProduto } from "../types/gestaoProdutosUI";

export default function Produtos() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeGerenciar = perfil === "Administrador" || perfil === "Financeiro";
  const filtros = useFiltrosProdutos(podeGerenciar);
  const { produtos, consulta } = filtros;
  const { isLoading, isError } = consulta;
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(min-width: 1024px)");
    const atualizar = () => setDesktop(media.matches);
    atualizar();
    media.addEventListener("change", atualizar);
    return () => media.removeEventListener("change", atualizar);
  }, []);

  const [dialogo, setDialogo] = useState<DialogoProduto>({ tipo: "fechado" });
  const alterandoStatus = useIsMutating({ mutationKey: ["produtos", "editar"] }) > 0;
  const [avisoOperacao, setAvisoOperacao] = useState<string | null>(null);
  const abrirNovoProduto = () => {
    setDialogo({ tipo: "cadastro" });
  };

  const abrirEdicaoProduto = (produto: Produto) => {
    setDialogo({ tipo: "edicao", produto });
  };
  const fecharDialogo = () => setDialogo({ tipo: "fechado" });

  const controlesProps = {
    podeGerenciar,
    buscaNome: filtros.buscaNome,
    setBuscaNome: filtros.setBuscaNome,
    filtroTipo: filtros.filtroTipo,
    setFiltroTipo: filtros.setFiltroTipo,
    filtroStatus: filtros.filtroStatus,
    setFiltroStatus: filtros.setFiltroStatus,
    categoriasDisponiveis: filtros.categoriasDisponiveis,
    possuiFiltrosAtivos: filtros.possuiFiltrosAtivos,
    limparFiltros: filtros.limparFiltros,
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-background-app">
      <PageHeader
        title="Catálogo de Produtos"
        badge={
          !isLoading && !isError ? (
            <Badge variante="neutral" className="hidden sm:inline-flex font-medium tabular-nums">
              {produtos.length} {produtos.length === 1 ? "produto" : "produtos"}
            </Badge>
          ) : undefined
        }
        extraRow={!desktop ? <ControlesProdutos {...controlesProps} desktop={false} /> : undefined}
      >
        {desktop && <ControlesProdutos {...controlesProps} desktop />}
        {podeGerenciar && (
          <Button
            size="sm"
            onClick={abrirNovoProduto}
            className="controle-compacto h-7 py-0 px-2.5 gap-1 text-xs font-medium shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sm:hidden">Novo</span>
            <span className="hidden sm:inline">Novo produto</span>
          </Button>
        )}
      </PageHeader>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 max-w-[1440px] w-full mx-auto">
        {avisoOperacao && (
          <AlertBanner
            variante="success"
            className="px-4 py-2.5 text-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <span>{avisoOperacao}</span>
              <button
                type="button"
                onClick={() => setAvisoOperacao(null)}
                className="text-xs font-semibold underline cursor-pointer shrink-0"
              >
                Dispensar
              </button>
            </div>
          </AlertBanner>
        )}

        <ListaProdutos
          scrollRef={scrollRef}
          produtos={produtos}
          isLoading={isLoading}
          isError={isError}
          error={consulta.error}
          refetch={consulta.refetch}
          desktop={desktop}
          podeGerenciar={podeGerenciar}
          alterandoStatus={alterandoStatus}
          possuiFiltrosAtivos={filtros.possuiFiltrosAtivos}
          limparFiltros={filtros.limparFiltros}
          aoNovo={abrirNovoProduto}
          aoEditar={abrirEdicaoProduto}
          aoStatus={produto => setDialogo({ tipo: "status", produto })}
        />
      </div>

      {(dialogo.tipo === "cadastro" || dialogo.tipo === "edicao") && (
        <ModalProduto
          key={dialogo.tipo === "edicao" ? `edicao-${dialogo.produto.id}` : "cadastro"}
          onClose={fecharDialogo}
          produtoEdicao={dialogo.tipo === "edicao" ? dialogo.produto : undefined}
          onSucesso={setAvisoOperacao}
        />
      )}

      {dialogo.tipo === "status" && (
        <ConfirmarStatusProduto
          produto={dialogo.produto}
          onFechar={fecharDialogo}
          onSucesso={setAvisoOperacao}
        />
      )}
    </div>
  );
}

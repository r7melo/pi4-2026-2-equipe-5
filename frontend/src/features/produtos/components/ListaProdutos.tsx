import { Package, Pencil, Power } from "lucide-react";
import { Fragment, useMemo, type RefObject } from "react";
import { useJanelaProdutos } from "../hooks/useJanelaProdutos";
import { useDimensoesProdutos, segmentosLargura } from "../hooks/useDimensoesProdutos";
import { Badge } from "@/shared/components/ui/Badge";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import EmptyState from "@/shared/components/feedback/EmptyState";
import { formatarMoeda } from "@/shared/lib/moeda";
import type { Produto } from "@/shared/types/produtos";
import { extrairMensagemErroProduto } from "../services/produtos";

interface ListaProdutosProps {
  scrollRef: RefObject<HTMLDivElement | null>;
  produtos: Produto[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
  desktop: boolean;
  podeGerenciar: boolean;
  alterandoStatus: boolean;
  possuiFiltrosAtivos: boolean;
  limparFiltros: () => void;
  aoNovo: () => void;
  aoEditar: (produto: Produto) => void;
  aoStatus: (produto: Produto) => void;
}

function AcoesProduto({ produto, alterandoStatus, aoEditar, aoStatus }: {
  produto: Produto;
} & Pick<ListaProdutosProps, "alterandoStatus" | "aoEditar" | "aoStatus">) {
  const rotuloStatus = `${produto.ativo ? "Inativar" : "Reativar"} ${produto.nome}`;
  return (
    <div className="inline-flex items-center justify-end gap-1 shrink-0">
      <IconActionButton
        size="sm"
        onClick={() => aoEditar(produto)}
        title={`Editar ${produto.nome}`}
        label={`Editar ${produto.nome}`}
      >
        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
      </IconActionButton>
      <IconActionButton
        size="sm"
        tone={produto.ativo ? "destructive" : "neutral"}
        disabled={alterandoStatus}
        onClick={() => aoStatus(produto)}
        title={rotuloStatus}
        label={rotuloStatus}
        className={!produto.ativo ? "hover:text-info hover:bg-info-light" : undefined}
      >
        <Power className="w-3.5 h-3.5" aria-hidden="true" />
      </IconActionButton>
    </div>
  );
}

export function ListaProdutos({
  scrollRef,
  produtos, isLoading, isError, error, refetch, desktop, podeGerenciar, alterandoStatus,
  possuiFiltrosAtivos, limparFiltros, aoNovo, aoEditar, aoStatus,
}: ListaProdutosProps) {
  const ids = useMemo(() => produtos.map(p => p.id), [produtos]);
  const janela = useJanelaProdutos(ids, scrollRef, `${desktop ? 'desktop' : 'mobile'}-${podeGerenciar}`, !isLoading && !isError);
  const colunas = podeGerenciar ? 6 : 4;
  const dimensaoTexto = useDimensoesProdutos(produtos, janela.virtual && desktop);
  const dimensoes = useMemo(() => {
    let preco = 0;
    for (const produto of produtos) {
      preco = Math.max(preco, produto.precoUnitario ?? 0);
    }
    return { preco: formatarMoeda(preco), status: produtos.some(p => !p.ativo) ? 'Inativo' : 'Ativo' };
  }, [produtos]);
  return (
    isLoading ? (
      <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
        <FeedbackLoading mensagem="Carregando catálogo de produtos..." />
      </div>
    ) : isError ? (
      <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
        <FeedbackErro
          mensagem={extrairMensagemErroProduto(
            error,
            "Não foi possível carregar o catálogo de produtos."
          )}
          onTentarNovamente={() => void refetch()}
        />
      </div>
    ) : produtos.length === 0 ? (
      <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
        <EmptyState
          icone={Package}
          titulo={
            possuiFiltrosAtivos
              ? "Nenhum produto encontrado para os filtros aplicados"
              : "Catálogo de produtos vazio"
          }
          descricao={
            possuiFiltrosAtivos
              ? "Ajuste a busca, troque a categoria ou limpe os filtros para visualizar os itens disponíveis."
              : "Cadastre os primeiros insumos padrão para agilizar as solicitações das obras."
          }
          acao={
            possuiFiltrosAtivos
              ? {
                  label: "Limpar filtros",
                  onClick: limparFiltros,
                }
              : podeGerenciar
                ? {
                    label: "Cadastrar primeiro produto",
                    onClick: aoNovo,
                  }
                : undefined
          }
        />
      </div>
    ) : (
      <div className="bg-surface border border-border-subtle rounded-xl overflow-hidden">
        {desktop ? (
          <div className="overflow-x-auto">
            <table ref={dimensaoTexto.tabelaRef} aria-rowcount={janela.virtual ? produtos.length + 1 : undefined} className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-border-subtle text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="py-2.5 px-4">Produto</th>
                  <th scope="col" className="py-2.5 px-4">Categoria</th>
                  <th scope="col" className="py-2.5 px-4">Unidade</th>
                  {podeGerenciar && (
                    <th scope="col" className="py-2.5 px-4 text-right">
                      Preço Unitário
                    </th>
                  )}
                  <th scope="col" className="py-2.5 px-4">Status</th>
                  {podeGerenciar && (
                    <th scope="col" className="py-2.5 px-4 text-right">
                      Ações
                    </th>
                  )}
                </tr>
              </thead>
              <tbody ref={janela.listaRef} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) janela.desfocar(); }} className="divide-y divide-border-subtle text-sm">
                {janela.virtual && <tr aria-hidden="true" style={{ visibility: 'collapse' }}>
                  {(['nome', 'tipo', 'unidade'] as const).map(coluna => <td key={coluna} data-dimensao-coluna={coluna} className={`py-2.5 px-4 ${coluna === 'nome' ? 'font-medium' : coluna === 'unidade' ? 'font-mono text-xs' : ''}`}>
                    {segmentosLargura(dimensaoTexto.larguras[coluna]).map((largura, i) => <span key={i} style={{ display: 'inline-block', width: largura, height: 0 }} />)}
                  </td>)}
                  {podeGerenciar && <td className="py-2.5 px-4 font-mono font-semibold">{dimensoes.preco}</td>}
                  <td className="py-2.5 px-4"><Badge variante="neutral" tamanho="sm" comBorda>{dimensoes.status}</Badge></td>
                  {podeGerenciar && <td className="py-2.5 px-4"><div className="w-[60px]" /></td>}
                </tr>}
                {janela.itens.map(({ indice, antes }) => { const produto = produtos[indice]; return (
                  <Fragment key={produto.id}>
                  {antes > 0 && <tr aria-hidden="true" style={{ height: antes, border: 0 }}><td colSpan={colunas} style={{ padding: 0, border: 0 }} /></tr>}
                  <tr
                    data-produto-id={produto.id}
                    aria-rowindex={janela.virtual ? indice + 2 : undefined}
                    onFocusCapture={() => janela.focar(produto.id)}
                    className={`transition-colors hover:bg-surface-subtle/50 ${
                      !produto.ativo ? "opacity-75" : ""
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-foreground">
                      {produto.nome}
                    </td>
                    <td className="py-2.5 px-4 text-foreground-secondary">
                      {produto.tipo}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground">
                      {produto.unidade}
                    </td>
                    {podeGerenciar && (
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-foreground tabular-nums">
                        {typeof produto.precoUnitario === "number"
                          ? formatarMoeda(produto.precoUnitario)
                          : "—"}
                      </td>
                    )}
                    <td className="py-2.5 px-4">
                      <Badge
                        variante={produto.ativo ? "success" : "neutral"}
                        tamanho="sm"
                        comBorda
                      >
                        {produto.ativo ? "Ativo" : "Inativo"}
                      </Badge>
                    </td>
                    {podeGerenciar && (
                      <td className="py-2.5 px-4 text-right">
                        <AcoesProduto produto={produto} alterandoStatus={alterandoStatus} aoEditar={aoEditar} aoStatus={aoStatus} />
                      </td>
                    )}
                  </tr>
                  </Fragment>
                ); })}
                {janela.final > 0 && <tr aria-hidden="true" style={{ height: janela.final, border: 0 }}><td colSpan={colunas} style={{ padding: 0, border: 0 }} /></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <ul ref={janela.listaRef} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) janela.desfocar(); }} aria-label="Lista de produtos" className="divide-y divide-border-subtle">
            {janela.itens.map(({ indice, antes }) => { const produto = produtos[indice]; return (
              <Fragment key={produto.id}>
              {antes > 0 && <li aria-hidden="true" style={{ height: antes, border: 0 }} />}
              <li
                data-produto-id={produto.id}
                aria-posinset={janela.virtual ? indice + 1 : undefined}
                aria-setsize={janela.virtual ? produtos.length : undefined}
                onFocusCapture={() => janela.focar(produto.id)}
                className={`p-3 space-y-1.5 ${!produto.ativo ? "opacity-75" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground leading-snug">
                      {produto.nome}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {produto.tipo} · <span className="font-mono">{produto.unidade}</span>
                    </p>
                  </div>
                  <Badge
                    variante={produto.ativo ? "success" : "neutral"}
                    tamanho="xs"
                    comBorda
                  >
                    {produto.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                    {podeGerenciar && typeof produto.precoUnitario === "number"
                      ? formatarMoeda(produto.precoUnitario)
                      : "—"}
                  </span>
                  {podeGerenciar && (
                    <AcoesProduto produto={produto} alterandoStatus={alterandoStatus} aoEditar={aoEditar} aoStatus={aoStatus} />
                  )}
                </div>
              </li>
              </Fragment>
            ); })}
            {janela.final > 0 && <li aria-hidden="true" style={{ height: janela.final, border: 0 }} />}
          </ul>
        )}
      </div>
    )
  );
}

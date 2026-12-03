import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Navigation, Package, Phone, MapPin, AlertCircle } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import EmptyState from "@/shared/components/feedback/EmptyState";
import { formatarDataBR } from "@/shared/lib/datas/br";
import { useInstalacoesInstalador, useDetalhesInstalacao } from "../hooks/useInstalador";
import { abrirRotaMapa } from "../lib/abrirRotaMapa";

export function PainelInstalacoes({ ativo }: { ativo: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: instalacoes, isLoading: loadingLista, isError: erroLista, refetch: refetchLista } = useInstalacoesInstalador();
  const paramObraId = searchParams.get("obraId");
  const selectedObraId = useMemo(() => {
    if (paramObraId) {
      const parsed = Number(paramObraId);
      if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
    }
    return instalacoes?.[0]?.obraId ?? null;
  }, [paramObraId, instalacoes]);
  const { data: detalhes, isLoading: loadingDetalhes, isError: erroDetalhes, refetch: refetchDetalhes } = useDetalhesInstalacao(ativo ? selectedObraId : null);
  const handleSelectObra = (valor: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("obraId", valor);
    setSearchParams(next);
  };
  return (loadingLista ? (
          <div className="flex-1 flex items-center justify-center">
            <FeedbackLoading mensagem="Carregando lista de instalações..." />
          </div>
        ) : erroLista ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <FeedbackErro
              titulo="Falha ao carregar instalações"
              mensagem="Não foi possível obter as informações de instalação da equipe."
              onTentarNovamente={() => void refetchLista()}
            />
          </div>
        ) : !instalacoes || instalacoes.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <EmptyState
              icone={Package}
              titulo="Nenhuma instalação escalada"
              descricao="Não há instalações agendadas para sua equipe no momento."
            />
          </div>
        ) : (
          <>
            <div className="bg-surface-subtle border-b border-border-subtle pt-3.5 pb-4 px-4 space-y-3">
              {instalacoes.length > 1 && (
                <div className="space-y-1">
                  <label
                    htmlFor="select-obra-instalador"
                    className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block"
                  >
                    Alternar Instalação
                  </label>
                  <SelectCampo
                    id="select-obra-instalador"
                    valor={selectedObraId ? String(selectedObraId) : ""}
                    onChange={handleSelectObra}
                    opcoes={instalacoes.map((item) => ({
                      valor: String(item.obraId),
                      rotulo: `${item.clienteNome} • ${item.endereco}`,
                    }))}
                    tamanho="sm"
                    className="h-8 rounded-lg bg-surface border-border-strong px-2.5 text-foreground"
                  />
                </div>
              )}

              {detalhes && (
                <>
                  <div className="flex justify-between items-start">
                    <div>
                      <Badge
                        variante="warning"
                        formato="rounded"
                        tamanho="sm"
                        comBorda
                        className="tracking-wide"
                      >
                        {detalhes.dataInicio && formatarDataBR(detalhes.dataInicio) !== "—"
                          ? `${formatarDataBR(detalhes.dataInicio)} • `
                          : ""}
                        {detalhes.equipeNome || "Equipe de Campo"}
                      </Badge>
                      <h1 className="text-xl font-bold mt-2 text-foreground leading-tight">
                        Instalação
                        <br />
                        {detalhes.clienteNome}
                      </h1>
                    </div>
                  </div>

                  <p className="text-muted-foreground text-xs flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                    <span className="leading-snug">{detalhes.endereco}</span>
                  </p>
                </>
              )}
            </div>

            {loadingDetalhes ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <FeedbackLoading mensagem="Carregando detalhes da obra selecionada..." />
              </div>
            ) : erroDetalhes ? (
              <div className="flex-1 flex items-center justify-center p-4">
                <FeedbackErro
                  titulo="Detalhes indisponíveis"
                  mensagem="Não foi possível carregar os detalhes desta instalação."
                  onTentarNovamente={() => void refetchDetalhes()}
                />
              </div>
            ) : !detalhes ? (
              <div className="flex-1 flex items-center justify-center p-4">
                <EmptyState
                  icone={Package}
                  titulo="Instalação não localizada"
                  descricao="Os dados da instalação selecionada não foram encontrados."
                />
              </div>
            ) : (
              <>
                <main className="flex-1 px-4 py-4 space-y-4">

                  <div className="bg-surface p-3.5 rounded-xl border border-border-subtle flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground font-medium">Cliente</p>
                      <h3 className="font-semibold text-sm text-foreground truncate">
                        {detalhes.clienteNome}
                      </h3>
                    </div>
                    {detalhes.clienteTelefone ? (
                      <TooltipTexto texto={`Ligar para ${detalhes.clienteNome}`}>
                        <a
                          href={`tel:${detalhes.clienteTelefone.replace(/[^\d+]/g, "")}`}
                          className="w-9 h-9 rounded-lg bg-surface-subtle hover:bg-muted border border-border-subtle text-foreground-secondary flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          aria-label={`Ligar para ${detalhes.clienteNome}`}
                        >
                          <Phone className="w-4 h-4 text-foreground-muted" />
                        </a>
                      </TooltipTexto>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-foreground-muted uppercase tracking-wider flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-muted-foreground" /> Resumo do Kit
                    </h3>
                    <div className="bg-surface rounded-xl border border-border-subtle overflow-hidden">
                      {detalhes.kit && detalhes.kit.length > 0 ? (
                        <ul className="divide-y divide-border-subtle">
                          {detalhes.kit.map((item) => (
                            <li
                              key={item.tipo}
                              className="py-2.5 px-3.5 flex items-center justify-between gap-2"
                            >
                              <span className="text-xs font-medium text-foreground">
                                {item.tipo}
                              </span>
                              <span className="text-xs font-bold font-mono tabular-nums text-foreground shrink-0">
                                {item.quantidade} unid.
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="p-4 text-xs text-muted-foreground text-center">
                          Nenhum item de kit registrado para esta instalação.
                        </div>
                      )}
                    </div>
                  </div>

                  {detalhes.instrucoes && (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-foreground-muted uppercase tracking-wider flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-muted-foreground" /> Instruções de Campo
                      </h3>
                      <div className="p-3.5 rounded-xl border border-border-subtle bg-surface-subtle text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                        {detalhes.instrucoes}
                      </div>
                    </div>
                  )}

                </main>

                <div className="sticky bottom-0 sm:rounded-b-xl bg-surface border-t border-border-subtle p-3.5 flex gap-2.5">
                  <Button
                    onClick={() => abrirRotaMapa(detalhes.endereco, detalhes.linkNavegacao)}
                    className="flex-1 h-11 text-xs font-semibold flex justify-center items-center gap-2 cursor-pointer"
                  >
                    <Navigation className="w-4 h-4" />
                    Iniciar Rota
                  </Button>

                </div>
              </>
            )}
          </>
        ));
}

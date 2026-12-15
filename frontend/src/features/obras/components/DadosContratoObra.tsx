import { Calendar, MapPin, CreditCard, Package, Zap } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { formatarDataBR } from "@/shared/lib/datas/br";
import type { ObraDetalhe } from "@/shared/types/obras";

interface DadosContratoObraProps { obra: ObraDetalhe; podeVerFaturamento: boolean; onAbrirMateriais: () => void; }
export function DadosContratoObra({ obra, podeVerFaturamento, onAbrirMateriais }: DadosContratoObraProps) {
  return (
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-surface p-5 rounded-xl border border-border-subtle space-y-5">
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <h2 className="text-xs font-bold text-foreground-muted uppercase tracking-wider">
                  Dados do Contrato e Local
                </h2>
                <Badge variante="neutral" tamanho="sm" comBorda>
                  {obra.categoria || "Categoria não informada"}
                </Badge>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-surface-subtle text-foreground-muted shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-medium">Localização</p>
                    <p className="text-sm font-semibold text-foreground">{obra.cliente?.cidade || "Cidade não informada"}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{obra.endereco || 'Endereço não informado'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-surface-subtle text-foreground-muted shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-medium">Capacidade Instalada</p>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {obra.quantidadePaineis == null ? 'Quantidade de painéis não informada' : `${obra.quantidadePaineis} módulos solares`}
                    </p>
                    {obra.quantidadeInversores != null ? (
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        {obra.quantidadeInversores} inversor(es)
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-surface-subtle text-foreground-muted shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-medium">Cronograma Previsto</p>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      Início: {obra.dataInicioEstimada ? formatarDataBR(obra.dataInicioEstimada) : "A definir"}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Conclusão: {obra.dataFimEstimada ? formatarDataBR(obra.dataFimEstimada) : "A definir"}
                    </p>
                  </div>
                </div>

                {obra.pagamento && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-surface-subtle text-foreground-muted shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-medium">
                        {podeVerFaturamento ? "Faturamento e Prazos" : "Prazo Contratual"}
                      </p>
                      <p className="text-sm font-semibold text-foreground font-mono tabular-nums">
                        {obra.pagamento.prazoContratualDias == null ? 'Prazo contratual não informado' : `Prazo: ${obra.pagamento.prazoContratualDias} dias`}
                      </p>
                      {podeVerFaturamento && obra.pagamento.dataConfirmacao && (
                        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                          Confirmado em: {formatarDataBR(obra.pagamento.dataConfirmacao)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {obra.descricao && (
                  <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                      Descrição da obra
                    </p>
                    <p className="text-xs text-foreground-secondary mt-1 leading-relaxed whitespace-pre-line">
                      {obra.descricao}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-border-subtle">
                <Button
                  onClick={onAbrirMateriais}
                  className="w-full flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Package className="w-4 h-4" />
                  Gerenciar Materiais da Obra
                </Button>
              </div>
            </div>
          </div>
  );
}

import { Package } from "lucide-react";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import type { BalancoMaterial } from "@/shared/types/relatorios";

interface Props {
  itens: BalancoMaterial[];
  carregando: boolean;
  erro: boolean;
  disponivel: boolean;
  recarregar: () => void;
}
export function BalancoMateriaisObra({ itens, carregando, erro, disponivel, recarregar }: Props) {
  const ocorrencias = new Map<string, number>();
  const linhas = itens.map(item => {
    const base = JSON.stringify(item);
    const ocorrencia = (ocorrencias.get(base) ?? 0) + 1;
    ocorrencias.set(base, ocorrencia);
    return { item, chave: `${base}-${ocorrencia}` };
  });
  return (
      <div className="bg-surface rounded-xl border border-border-subtle overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-foreground-muted" />
            <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider">
              Balanço de Materiais da Obra
            </h3>
          </div>
          <span className="text-xs text-muted-foreground font-mono tabular-nums">
            {itens.length} {itens.length === 1 ? "insumo" : "insumos"}
          </span>
        </div>

        {carregando ? <FeedbackLoading mensagem="Carregando balanço de materiais..." /> : erro ? (
          <FeedbackErro mensagem="Não foi possível consultar o balanço de materiais." onTentarNovamente={recarregar} />
        ) : !disponivel ? <p className="p-5 text-xs text-muted-foreground">O balanço estará disponível após a conclusão e a precificação da obra.</p> : itens.length === 0 ? (
          <div className="p-5 text-xs text-muted-foreground text-center">
            Nenhum insumo vinculado ao balanço físico desta obra até o momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-surface-subtle border-b border-border-subtle text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="py-2.5 px-5">Material / Insumo</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Qtd. Solicitada</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Qtd. Utilizada</th>
                  <th scope="col" className="py-2.5 px-5 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {linhas.map(({ item, chave }) => {
                  const comprada = item.quantidadeComprada ?? 0;
                  const utilizada = item.quantidadeUtilizada;
                  const saldo = utilizada == null ? null : Math.max(0, comprada - utilizada);
                  return (
                    <tr
                      key={chave}
                      className="hover:bg-surface-subtle/50 transition-colors"
                    >
                      <td className="py-2.5 px-5 font-medium text-foreground">
                        {item.tipo || "Material"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-foreground-secondary tabular-nums">
                        {comprada}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-foreground tabular-nums">
                        {utilizada ?? "—"}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold text-foreground tabular-nums">
                        {saldo ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

  );
}

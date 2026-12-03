import { useId } from "react";
import { Controller } from "react-hook-form";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import { DollarSign, HardHat, Package, AlertCircle, Building2, Calculator, Loader2 } from "lucide-react";
import { formatarMoeda } from "@/shared/lib/moeda";
import type { useLancamentoCustos } from "../hooks/useLancamentoCustos";

interface Props {
  obraId: number;
  clienteNome: string;
  editor: ReturnType<typeof useLancamentoCustos>;
}
export function FormularioLancamentoCustos({ obraId, clienteNome, editor }: Props) {
  const id = useId();
  return (
    <form noValidate onSubmit={editor.enviar} className="p-6 space-y-5">
      <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-subtle border border-border-subtle text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-surface border border-border-subtle text-foreground-muted shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-foreground truncate">{clienteNome}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Identificador do Contrato: #{obraId}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-surface border border-border-subtle text-foreground-secondary shrink-0">
          Apuração DRE
        </span>
      </div>

      {editor.erro && (
        <AlertBanner
          variante="destructive"
          icone={<AlertCircle className="w-4 h-4" />}
          className="rounded-xl p-3.5 font-medium"
        >
          {editor.erro}
        </AlertBanner>
      )}
      <div>
        <label
          htmlFor={id + "-valor-obra"}
          className="block text-xs font-semibold text-foreground-secondary mb-1.5 uppercase tracking-wide"
        >
          Valor do Contrato / Obra (R$)
        </label>
        <div className="relative">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1 text-muted-foreground">
            <DollarSign className="w-4 h-4 text-foreground-muted" />
            <span className="text-xs font-bold font-mono">R$</span>
          </div>
          <Input
            id={id + "-valor-obra"}
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            disabled={editor.salvando}
            className="pl-14 font-mono text-sm"
            {...editor.formulario.register("valorObra")}
          />
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">
          Receita bruta negociada junto ao cliente da obra para a apuração da DRE.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={id + "-custo-mao-obra"}
            className="block text-xs font-semibold text-foreground-secondary mb-1.5 uppercase tracking-wide"
          >
            Mão de Obra (R$)
          </label>
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1 text-muted-foreground">
              <HardHat className="w-4 h-4 text-foreground-muted" />
              <span className="text-xs font-bold font-mono">R$</span>
            </div>
            <Input
              id={id + "-custo-mao-obra"}
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              disabled={editor.salvando}
              className="pl-14 font-mono text-sm"
              {...editor.formulario.register("custoMaoObra")}
            />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Pagamentos a instaladores e terceiros.
          </p>
        </div>

        <div>
          <label
            htmlFor={id + "-custo-insumos"}
            className="block text-xs font-semibold text-foreground-secondary mb-1.5 uppercase tracking-wide"
          >
            Insumos e Peças (R$)
          </label>
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1 text-muted-foreground">
              <Package className="w-4 h-4 text-foreground-muted" />
              <span className="text-xs font-bold font-mono">R$</span>
            </div>
            <Input
              id={id + "-custo-insumos"}
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              disabled={editor.salvando}
              className="pl-14 font-mono text-sm"
              {...editor.formulario.register("custoInsumos")}
            />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Cabos, fixadores e complementos.
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={id + "-pagamento"} className="block text-xs font-semibold text-foreground-secondary">
          Data de confirmação do pagamento
        </label>
        <Controller
          control={editor.formulario.control}
          name="dataConfirmacaoPagamento"
          render={({ field }) => (
            <DatePickerBR id={id + "-pagamento"} valor={field.value} onChange={field.onChange} disabled={editor.salvando} />
          )}
        />
        <p className="text-[11px] text-muted-foreground">Informe a data confirmada. Deixar em branco mantém a data já registrada.</p>
      </div>
      <div className="p-4 rounded-xl bg-surface-subtle border border-border-subtle">
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-border-subtle">
          <span className="text-xs font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-2">
            <Calculator className="w-4 h-4 text-foreground-muted" />
            Prévia da Margem Operacional
          </span>
          <span aria-live="polite" className="text-xs font-semibold text-muted-foreground">
            {editor.previa.textoMargem}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-[11px] text-muted-foreground">Custos Totais Lançados</p>
            <p className="font-mono font-bold text-sm text-foreground mt-0.5">
              {formatarMoeda(editor.previa.custoTotal)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted-foreground">Margem Bruta Estimada</p>
            <p
              className={`font-mono font-bold text-sm mt-0.5 ${
                editor.previa.resultado >= 0 ? "text-success" : "text-destructive"
              }`}
            >
              {formatarMoeda(editor.previa.resultado)}
            </p>
          </div>
        </div>
      </div>
      <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={editor.fechar}
          disabled={editor.salvando}
          className="cursor-pointer"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={editor.salvando}
          className="flex items-center gap-2 cursor-pointer"
        >
          {editor.salvando ? (
            <>
              <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
              <span>Gravando...</span>
            </>
          ) : (
            "Salvar Valores"
          )}
        </Button>
      </div>
    </form>
  );
}

import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { ModalLancamentoCustos } from "./ModalLancamentoCustos";
import { BalancoMateriaisObra } from "./BalancoMateriaisObra";
import { formatarMoeda } from "@/shared/lib/moeda";
import type { CustosObra } from "@/shared/types/relatorios";
import type { ApuracaoDrePainel, BannerParcialDre } from "../lib/apuracaoDre";
import { rotuloStatusObra, varianteStatusObra } from "@/shared/lib/statusObra";
import { usePainelDreObra } from "../hooks/usePainelDreObra";
import { TrendingUp, TrendingDown, DollarSign, BarChart3, ExternalLink, PlusCircle, AlertTriangle, HardHat, Package } from "lucide-react";

interface PainelDREProps {
  obraId: number;
  clienteNome: string;
  categoria?: string;
  cidade?: string;
  statusObra: string;
}

interface PainelDREConteudoProps {
  obraId: number;
  clienteNome: string;
  categoria?: string;
  cidade?: string;
  statusObra: string;
  podeGerenciarCustos: boolean;
  apuracao: ApuracaoDrePainel;
  bannerParcial: BannerParcialDre | null;
  custos?: CustosObra;
  balanco: ReturnType<typeof usePainelDreObra>["balanco"];
}


function PainelDREConteudo({
  obraId,
  clienteNome,
  categoria,
  cidade,
  statusObra,
  podeGerenciarCustos,
  apuracao,
  bannerParcial,
  custos,
  balanco,
}: PainelDREConteudoProps) {
  const navigate = useNavigate();
  const [modalAberto, setModalAberto] = useState(false);
  const botaoLancamento = useRef<HTMLButtonElement>(null);

  const positivo = apuracao.resultado >= 0;
  const textoCusto = (valor: number) => (valor > 0 ? `-${formatarMoeda(valor)}` : formatarMoeda(0));

  return (
    <div className="@container/dre space-y-5">
      <div className="bg-surface rounded-xl border border-border-subtle p-4 flex flex-col @2xl/dre:flex-row @2xl/dre:items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-sm font-bold text-foreground truncate">{clienteNome}</h2>
            <Badge variante={varianteStatusObra(statusObra)} tamanho="xs" comBorda>
              {rotuloStatusObra(statusObra)}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {categoria || "Residencial"}
            {cidade ? ` · ${cidade}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full @2xl/dre:w-auto max-w-full shrink-0">
          {podeGerenciarCustos && (
            <Button
              ref={botaoLancamento}
              onClick={evento => {
                // WebKit não foca botões pelo clique; o diálogo precisa guardar o invocador real.
                evento.currentTarget.focus();
                setModalAberto(true);
              }}
              className="flex-auto @2xl/dre:flex-none min-w-0 justify-center min-h-8 h-auto px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium cursor-pointer whitespace-normal"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              Lançar / Atualizar Custos
            </Button>
          )}

          <TooltipTexto texto="Ir para página detalhada da obra">
            <Button
              variant="outline"
              onClick={() =>
                navigate(`/obras/${obraId}`, {
                  state: { from: "/financeiro", selectedObraId: obraId },
                })
              }
              className="flex-auto @2xl/dre:flex-none min-w-0 justify-center min-h-8 h-auto px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium cursor-pointer whitespace-normal"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              Ver Obra
            </Button>
          </TooltipTexto>
        </div>
      </div>
      {bannerParcial && (
        <AlertBanner
          variante="warning"
          role="status"
          icone={<AlertTriangle className="w-5 h-5" />}
          titulo={bannerParcial.titulo}
          className="rounded-xl p-4"
        >
          {bannerParcial.descricao}
        </AlertBanner>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
        <div className="min-w-0 bg-surface rounded-xl p-5 border border-border-subtle">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-muted-foreground">Valor da Obra (Receita)</p>
            <DollarSign className="w-4 h-4 text-muted-foreground" />
          </div>
          <p className="text-2xl font-bold font-mono tracking-tight tabular-nums text-foreground wrap-anywhere">
            {formatarMoeda(apuracao.valorObra)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Faturamento contratado da instalação
          </p>
        </div>

        <div className="min-w-0 bg-surface rounded-xl p-5 border border-border-subtle">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-muted-foreground">Custo Total Apurado</p>
            <TrendingDown className="w-4 h-4 text-destructive" />
          </div>
          <p className="text-2xl font-bold font-mono tracking-tight tabular-nums text-foreground wrap-anywhere">
            {formatarMoeda(apuracao.custoTotal)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Mão de obra + Insumos de instalação
          </p>
        </div>

        <div
          className={`min-w-0 rounded-xl p-5 border ${
            positivo
              ? "bg-success-light/30 border-success-border/60"
              : "bg-destructive-light/30 border-destructive-border/60"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <p className={`text-xs font-semibold ${positivo ? "text-success" : "text-destructive"}`}>
              Resultado da Obra
            </p>
            <TrendingUp
              className={`w-4 h-4 ${positivo ? "text-success" : "text-destructive"}`}
            />
          </div>
          <p
            className={`text-2xl font-bold font-mono tracking-tight tabular-nums wrap-anywhere ${
              positivo ? "text-success" : "text-destructive"
            }`}
          >
            {formatarMoeda(apuracao.resultado)}
          </p>
          <p
            className={`text-xs mt-1 font-semibold tabular-nums ${
              positivo ? "text-success" : "text-destructive"
            }`}
          >
            {apuracao.margemPercentual}% de margem
          </p>
        </div>
      </div>
      <div className="bg-surface rounded-xl border border-border-subtle overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-foreground-muted" />
            <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider">
              Demonstrativo de Resultado da Obra (DRE)
            </h3>
          </div>
          <span className="text-xs text-muted-foreground font-mono">DRE Sintético</span>
        </div>

        <div className="divide-y divide-border-subtle text-sm">
          <div className="px-5 py-3.5 flex items-center justify-between">
            <span className="text-foreground-secondary font-medium">Valor da Obra (Receita Bruta)</span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {formatarMoeda(apuracao.valorObra)}
            </span>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HardHat className="w-4 h-4 text-muted-foreground" />
              <span className="text-foreground-secondary">(-) Custo de Mão de Obra e Instalação</span>
            </div>
            <span className="font-mono font-medium tabular-nums text-destructive">
              {textoCusto(apuracao.custoMaoObra)}
            </span>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-muted-foreground" />
              <span className="text-foreground-secondary">(-) Custo de Insumos e Materiais</span>
            </div>
            <span className="font-mono font-medium tabular-nums text-destructive">
              {textoCusto(apuracao.custoInsumos)}
            </span>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-between bg-surface-subtle/30 font-medium">
            <span className="text-foreground-muted">(=) Custo Total Apurado</span>
            <span className="font-mono tabular-nums text-destructive">
              {textoCusto(apuracao.custoTotal)}
            </span>
          </div>
          <div className="px-5 py-4 flex items-center justify-between bg-surface-subtle/50 font-bold border-t border-border-subtle">
            <span className="text-foreground">(=) Resultado da Obra (Valor da Obra − Custo Total)</span>
            <span className={`font-mono text-base tabular-nums ${positivo ? "text-success" : "text-destructive"}`}>
              {formatarMoeda(apuracao.resultado)}
            </span>
          </div>
        </div>
      </div>

      <BalancoMateriaisObra {...balanco} />
      <ModalLancamentoCustos
        focoRetorno={() => botaoLancamento.current}
        isOpen={modalAberto}
        onClose={() => setModalAberto(false)}
        obraId={obraId}
        clienteNome={clienteNome}
        custosAtuais={custos}
      />
    </div>
  );
}

export function PainelDRE(props: PainelDREProps) {
  const perfil = useAuthStore(s => s.usuario?.perfil?.nomePerfil);
  const painel = usePainelDreObra(props.obraId, props.statusObra);
  if (painel.carregando) return <FeedbackLoading mensagem="Consultando apuração contábil e custos no servidor..." />;
  if (painel.erroFatal) return <FeedbackErro titulo="Falha ao consultar demonstrativo financeiro" mensagem={painel.mensagemErro} onTentarNovamente={painel.recarregar} />;
  return (
    <PainelDREConteudo
      key={perfil === "Financeiro" ? "editavel" : "leitura"}
      {...props}
      podeGerenciarCustos={perfil === "Financeiro"}
      apuracao={painel.apuracao}
      bannerParcial={painel.bannerParcial}
      custos={painel.custos}
      balanco={painel.balanco}
    />
  );
}

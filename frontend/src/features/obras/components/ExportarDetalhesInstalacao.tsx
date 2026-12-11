import { useRef } from "react";
import { Download, FileText, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/shared/components/shadcn/dropdown-menu";
import { useExportarInstalacao } from "../hooks/useExportarInstalacao";
import type { ExportarDetalhesInstalacaoProps } from "../types/exportacaoInstalacao";
import { descreverFaltanteInstalacao } from "@/shared/lib/instalacao";
import { cn } from "@/shared/lib/utils";

export function ExportarDetalhesInstalacao({ obraId, contextoValido, sinalContexto, somenteIcone = false }: ExportarDetalhesInstalacaoProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const { estado, iniciar, confirmarParcial, cancelar, tentarNovamente } = useExportarInstalacao(obraId, contextoValido, sinalContexto);
  const estaOcupado = estado.fase === "verificando" || estado.fase === "gerando";

  return (
    <div className="relative inline-block text-left">
      <DropdownMenu modal={false}>
        <TooltipTexto texto="Exportar detalhes da instalação">
          <DropdownMenuTrigger
            ref={btnRef}
            disabled={estaOcupado}
            aria-label="Exportar detalhes da instalação"
            render={<Button variant="outline" size="sm"
              className={cn("controle-compacto text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer", somenteIcone ? "h-8 w-8 p-0" : "h-7 px-2.5")} />}
          >
            {estaOcupado ? <Loader2 aria-hidden="true" className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <Download aria-hidden="true" className="w-3.5 h-3.5" />}
            {!somenteIcone && <span className="hidden sm:inline">Exportar</span>}
          </DropdownMenuTrigger>
        </TooltipTexto>
        <DropdownMenuContent
          align="end"
          aria-label="Opções de exportação"
          finalFocus={contextoValido() && estado.fase !== "confirmando"}
          className="w-48 min-w-0 rounded-lg border border-border-subtle bg-surface px-0 py-1 text-xs shadow-none ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-3 py-1.5 text-[10px] font-normal normal-case text-muted-foreground border-b border-border-subtle/60 select-none">
              Exporta os dados salvos da obra
            </DropdownMenuLabel>
            {estado.fase === "erro" && (
              <DropdownMenuItem variant="destructive" onClick={() => void tentarNovamente()}
                className="w-full rounded-none px-3 py-2 text-destructive data-highlighted:bg-destructive/10 font-medium border-b border-border-subtle/60">
                <span>Tentar novamente</span>
                <span className="text-[10px] uppercase font-bold">{estado.formato}</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => void iniciar("pdf")}
              className="w-full justify-start gap-2 rounded-none px-3 py-2 text-foreground-secondary data-highlighted:bg-surface-subtle data-highlighted:text-foreground-secondary">
              <FileText className="w-3.5 h-3.5 text-destructive" aria-hidden="true" />
              <span>Exportar em PDF</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void iniciar("xlsx")}
              className="w-full justify-start gap-2 rounded-none px-3 py-2 text-foreground-secondary data-highlighted:bg-surface-subtle data-highlighted:text-foreground-secondary">
              <FileSpreadsheet className="w-3.5 h-3.5 text-success" aria-hidden="true" />
              <span>Exportar em Excel</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {estado.fase === "confirmando" && (
        <ConfirmDialog
          isOpen={true}
          variant="warning"
          titulo="Exportar com dados incompletos?"
          descricao="Algumas informações desta instalação ainda não foram cadastradas:"
          labelConfirmar="Exportar mesmo assim"
          labelCancelar="Cancelar"
          origemFoco={btnRef}
          podeRestaurarFoco={contextoValido}
          onClose={cancelar}
          onConfirm={() => void confirmarParcial()}
          conteudo={
            <ul className="text-xs text-muted-foreground list-disc list-inside text-left my-3 space-y-1 bg-surface-subtle p-3 rounded-md max-h-[35dvh] overflow-y-auto">
              {estado.faltantes.map((f) => <li key={`${f.grupo}:${f.programacaoId ?? "obra"}`}>{descreverFaltanteInstalacao(f)}</li>)}
            </ul>
          }
        />
      )}
    </div>
  );
}

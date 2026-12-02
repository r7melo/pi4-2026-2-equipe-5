import { Save } from "lucide-react";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Input } from "@/shared/components/ui/Input";
import { Button } from "@/shared/components/ui/Button";
import { ComboboxPesquisavel } from "@/shared/components/ui/ComboboxPesquisavel";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { TIPOS_PRODUTO_CANONICOS, UNIDADES_PRODUTO_CANONICAS } from "../lib/validacaoProduto";
import type { useEditorProduto } from "../hooks/useEditorProduto";

const opcoesTipos = TIPOS_PRODUTO_CANONICOS.map(item => ({ valor: item, rotulo: item }));
const opcoesUnidades = UNIDADES_PRODUTO_CANONICAS.map(item => ({ valor: item, rotulo: item }));

interface FormularioProdutoProps {
  editor: ReturnType<typeof useEditorProduto>;
}

export function FormularioProduto({ editor }: FormularioProdutoProps) {
  const { nome, tipo, unidade, precoUnitario, ativo } = editor.dados;
  const { nome: nomeId, tipo: tipoId, unidade: unidadeId, precoUnitario: precoId } = editor.ids;
  const { erroCampo, salvando, emEdicao, alterarCampo, salvar, fechar } = editor;
  return (
    <form onSubmit={salvar} className="p-5 space-y-4" noValidate>
      <fieldset disabled={salvando} className="space-y-4 min-w-0">
        {erroCampo && !erroCampo.campo && (
          <AlertBanner variante="destructive" className="font-medium">
            {erroCampo.mensagem}
          </AlertBanner>
        )}

        <div className="space-y-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Especificação
          </p>

          <Input
            id={nomeId}
            label="Nome do produto"
            required
            autoFocus
            maxLength={200}
            placeholder="Ex: Painel Solar Monocristalino 550W"
            value={nome}
            onChange={e => alterarCampo("nome", e.target.value)}
            error={erroCampo?.campo === "nome" ? erroCampo.mensagem : undefined}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor={tipoId}
                className="block text-sm font-semibold text-foreground-muted"
              >
                Categoria / Tipo <span aria-hidden="true" className="text-destructive ml-0.5">*</span>
              </label>
              <ComboboxPesquisavel
                id={tipoId}
                listboxAriaLabel="Categorias de produto"
                permitirTextoLivre
                compacto={false}
                opcoes={opcoesTipos}
                valorSelecionado={tipo}
                textoInicial={tipo}
                placeholder="Ex: Módulo Fotovoltaico"
                ariaInvalid={erroCampo?.campo === "tipo" || undefined}
                ariaDescribedBy={erroCampo?.campo === "tipo" ? `${tipoId}-erro` : undefined}
                onSelecionar={valor => { if (valor) alterarCampo("tipo", valor); }}
                onTextoChange={texto => alterarCampo("tipo", texto)}
              />
              {erroCampo?.campo === "tipo" && (
                <p id={`${tipoId}-erro`} className="text-xs text-destructive font-medium">
                  {erroCampo.mensagem}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={unidadeId}
                className="block text-sm font-semibold text-foreground-muted"
              >
                Unidade <span aria-hidden="true" className="text-destructive ml-0.5">*</span>
              </label>
              <ComboboxPesquisavel
                id={unidadeId}
                listboxAriaLabel="Unidades de medida"
                permitirTextoLivre
                compacto={false}
                opcoes={opcoesUnidades}
                valorSelecionado={unidade}
                textoInicial={unidade}
                placeholder="Ex: un, m, kit"
                ariaInvalid={erroCampo?.campo === "unidade" || undefined}
                ariaDescribedBy={erroCampo?.campo === "unidade" ? `${unidadeId}-erro` : undefined}
                onSelecionar={valor => { if (valor) alterarCampo("unidade", valor); }}
                onTextoChange={texto => alterarCampo("unidade", texto)}
              />
              {erroCampo?.campo === "unidade" && (
                <p id={`${unidadeId}-erro`} className="text-xs text-destructive font-medium">
                  {erroCampo.mensagem}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-border-subtle space-y-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Valor e disponibilidade
          </p>

          <Input
            id={precoId}
            label="Preço unitário de referência (R$)"
            required
            inputMode="decimal"
            placeholder="0,00"
            className="font-mono tabular-nums text-right"
            value={precoUnitario}
            onChange={e => alterarCampo("precoUnitario", e.target.value)}
            helperText="Valor utilizado no momento da solicitação do material na obra."
            error={erroCampo?.campo === "precoUnitario" ? erroCampo.mensagem : undefined}
          />

          {emEdicao && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-subtle px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground-secondary">
                  Status no catálogo
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Itens inativos ficam ocultos em novas solicitações.
                </p>
              </div>
              <SegmentedControl
                opcoes={[
                  { valor: "ativo", rotulo: "Ativo" },
                  { valor: "inativo", rotulo: "Inativo" },
                ]}
                valor={ativo ? "ativo" : "inativo"}
                onChange={valor => alterarCampo("ativo", valor === "ativo")}
                ariaLabel="Status do produto no catálogo"
                tamanho="xs"
              />
            </div>
          )}
        </div>

        <div className="-mx-5 -mb-5 px-5 py-3.5 border-t border-border-subtle bg-surface-subtle flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={fechar}
            disabled={salvando}
            className="h-10"
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando} className="h-10">
            <Save className="w-4 h-4" aria-hidden="true" />
            {salvando
              ? "Salvando..."
              : emEdicao
                ? "Salvar alterações"
                : "Cadastrar produto"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

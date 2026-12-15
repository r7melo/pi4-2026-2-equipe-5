import { Controller } from "react-hook-form";
import { Loader2, Building2, MapPin, Zap, Cpu, Clock, FileText } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { CATEGORIAS_OBRA } from "@/shared/constants/categoriasObra";
import type { ObraDetalhe } from "@/shared/types/obras";
import type { useEditorObra } from "../hooks/useEditorObra";

const OPCOES_CATEGORIA = [{ valor: '', rotulo: 'Não informada' }, ...CATEGORIAS_OBRA.map((cat) => ({ valor: cat, rotulo: cat }))];
const numeroOpcional = (valor: string | number | null | undefined) =>
  valor == null || (typeof valor === 'string' && valor.trim() === '') ? undefined : Number(valor);

interface FormularioEditarObraProps { obra: ObraDetalhe; editor: ReturnType<typeof useEditorObra>; onClose: () => void; }
export function FormularioEditarObra({ obra, editor, onClose }: FormularioEditarObraProps) {
  const { formulario: { register, control, clearErrors, formState: { errors } }, salvando } = editor;
  return (
      <form onSubmit={editor.enviar} className="p-6 space-y-5">
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-subtle border border-border-subtle text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-surface border border-border-subtle text-foreground-muted shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-foreground truncate">{obra.cliente?.nome || "Cliente"}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Obra #{obra.id} • Status: {obra.status}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-surface border border-border-subtle text-foreground-secondary shrink-0">
            {obra.categoria || "Categoria não informada"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Cidade"
            required={Boolean(obra.cliente.cidade)}
            placeholder="Ex: Campinas"
            icon={<Building2 className="w-4 h-4" />}
            error={errors.cidade?.message}
            {...register("cidade")}
          />

          <div className="space-y-1.5 w-full">
            <label
              htmlFor="editar-categoria"
              className="block text-sm font-semibold text-foreground-muted"
            >
              Categoria da Obra
            </label>
            <Controller
              name="categoria"
              control={control}
              render={({ field }) => (
                <SelectCampo
                  id="editar-categoria"
                  valor={field.value}
                  onChange={field.onChange}
                  opcoes={obra.categoria ? OPCOES_CATEGORIA.filter(opcao => opcao.valor !== '') : OPCOES_CATEGORIA}
                  tamanho="md"
                  className="h-[42px] rounded-lg px-4"
                  ref={field.ref}
                />
              )}
            />
          </div>
        </div>
        <Input
          label="Endereço Completo"
          required={Boolean(obra.endereco)}
          placeholder="Não informado"
          icon={<MapPin className="w-4 h-4" />}
          error={errors.endereco?.message}
          {...register("endereco")}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label="Painéis Solares"
            type="number"
            min={1}
            required={obra.quantidadePaineis != null}
            placeholder="Não informado"
            icon={<Zap className="w-4 h-4 text-warning" />}
            className="font-mono text-foreground"
            error={errors.quantidadePaineis?.message}
            {...register("quantidadePaineis", { setValueAs: numeroOpcional })}
          />

          <Input
            label="Inversores"
            type="number"
            min={0}
            required={obra.quantidadeInversores != null}
            placeholder="Não informado"
            icon={<Cpu className="w-4 h-4 text-muted-foreground" />}
            className="font-mono text-foreground"
            error={errors.quantidadeInversores?.message}
            {...register("quantidadeInversores", { setValueAs: numeroOpcional })}
          />

          <Input
            label="Prazo Contratual (dias)"
            type="number"
            min={1}
            required={obra.pagamento.prazoContratualDias != null}
            placeholder="Não informado"
            icon={<Clock className="w-4 h-4 text-muted-foreground" />}
            className="font-mono text-foreground"
            error={errors.prazoContratualDias?.message}
            {...register("prazoContratualDias", { setValueAs: numeroOpcional })}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 w-full">
            <label
              htmlFor="editar-inicio-estimado"
              className="block text-sm font-semibold text-foreground-muted"
            >
              Início Estimado
            </label>
            <Controller name="dataInicioEstimada" control={control} render={({ field }) => (
              <DatePickerBR id="editar-inicio-estimado" ref={field.ref} valor={field.value ?? ""}
                onChange={(valor) => { field.onChange(valor); clearErrors("dataInicioEstimada"); }}
                onLimpar={() => { field.onChange(""); clearErrors("dataInicioEstimada"); }}
                invalido={Boolean(errors.dataInicioEstimada)} ariaDescribedBy={errors.dataInicioEstimada ? "editar-inicio-estimado-erro" : undefined}
                align="start" className="h-10 text-sm" />
            )} />
            {errors.dataInicioEstimada?.message && <p id="editar-inicio-estimado-erro" className="text-xs text-destructive font-medium">{errors.dataInicioEstimada.message}</p>}
          </div>
          <div className="space-y-1.5 w-full">
            <label
              htmlFor="editar-conclusao-estimada"
              className="block text-sm font-semibold text-foreground-muted"
            >
              Conclusão Estimada
            </label>
            <Controller name="dataFimEstimada" control={control} render={({ field }) => (
              <DatePickerBR id="editar-conclusao-estimada" ref={field.ref} valor={field.value ?? ""}
                onChange={(valor) => { field.onChange(valor); clearErrors("dataFimEstimada"); }}
                onLimpar={() => { field.onChange(""); clearErrors("dataFimEstimada"); }}
                invalido={Boolean(errors.dataFimEstimada)} ariaDescribedBy={errors.dataFimEstimada ? "editar-conclusao-estimada-erro" : undefined}
                align="end" className="h-10 text-sm" />
            )} />
            {errors.dataFimEstimada?.message && <p id="editar-conclusao-estimada-erro" className="text-xs text-destructive font-medium">{errors.dataFimEstimada.message}</p>}
          </div>
        </div>
        <div className="space-y-1.5 w-full">
          <label
            htmlFor="editar-descricao"
            className="block text-sm font-semibold text-foreground-muted"
          >
            Observações / Descrição do Projeto
          </label>
          <div className="relative">
            <div className="absolute left-3.5 top-3 text-subtle-foreground pointer-events-none">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </div>
            <textarea
              id="editar-descricao"
              rows={3}
              placeholder="Instruções de acesso, orientações técnicas..."
              className="w-full rounded-lg border bg-surface-subtle border-border-subtle pl-10 pr-4 py-2.5 text-sm text-foreground-secondary placeholder-subtle-foreground transition-all focus:bg-surface focus:border-border-strong custom-scrollbar resize-none"
              {...register("descricao")}
            />
          </div>
        </div>
        <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={salvando}
            className="h-10 cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={salvando}
            className="h-10 flex items-center gap-2 cursor-pointer"
          >
            {salvando ? (
              <>
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
                <span>Salvando...</span>
              </>
            ) : (
              "Salvar Alterações"
            )}
          </Button>
        </div>
      </form>
  );
}

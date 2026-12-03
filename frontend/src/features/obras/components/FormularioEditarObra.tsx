import { Controller } from "react-hook-form";
import { Loader2, Building2, MapPin, Zap, Cpu, Clock, ChevronDown, FileText } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import type { ObraDetalhe } from "@/shared/types/obras";
import type { useEditorObra } from "../hooks/useEditorObra";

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
            {obra.categoria || "Residencial"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Cidade"
            required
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
              Categoria da Obra <span className="text-destructive ml-1">*</span>
            </label>
            <div className="relative">
              <select
                id="editar-categoria"
                {...register("categoria")}
                className="w-full appearance-none rounded-lg border bg-surface-subtle border-border-subtle pl-4 pr-10 py-2.5 text-sm text-foreground-secondary transition-all focus:bg-surface focus:border-border-strong cursor-pointer"
              >
                <option value="Residencial" className="bg-surface text-foreground">
                  Residencial
                </option>
                <option value="Comercial" className="bg-surface text-foreground">
                  Comercial
                </option>
              </select>
              <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>
        <Input
          label="Endereço Completo"
          required
          placeholder="Rua, número, bairro..."
          icon={<MapPin className="w-4 h-4" />}
          error={errors.endereco?.message}
          {...register("endereco")}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label="Painéis Solares"
            type="number"
            min={1}
            required
            icon={<Zap className="w-4 h-4 text-warning" />}
            className="font-mono text-foreground"
            error={errors.quantidadePaineis?.message}
            {...register("quantidadePaineis", { valueAsNumber: true })}
          />

          <Input
            label="Inversores"
            type="number"
            min={0}
            required
            icon={<Cpu className="w-4 h-4 text-muted-foreground" />}
            className="font-mono text-foreground"
            error={errors.quantidadeInversores?.message}
            {...register("quantidadeInversores", { valueAsNumber: true })}
          />

          <Input
            label="Prazo Contratual (dias)"
            type="number"
            min={1}
            required
            icon={<Clock className="w-4 h-4 text-muted-foreground" />}
            className="font-mono text-foreground"
            error={errors.prazoContratualDias?.message}
            {...register("prazoContratualDias", { valueAsNumber: true })}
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

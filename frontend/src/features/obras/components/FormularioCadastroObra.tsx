import { useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller } from "react-hook-form";
import { Save, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { CATEGORIAS_OBRA } from "@/shared/constants/categoriasObra";
import type { useCadastroObra } from "../hooks/useCadastroObra";

const OPCOES_CATEGORIA = CATEGORIAS_OBRA.map((cat) => ({ valor: cat, rotulo: cat }));

const CLASSE_CONTROLE_OBRA =
  "w-full h-11 rounded-lg border border-border-strong bg-surface-subtle focus:bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 disabled:opacity-50 transition-colors";

const CLASSE_CONTROLE_PAINEL =
  "w-full h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 disabled:opacity-50 transition-colors";

export function FormularioCadastroObra({ cadastro }: { cadastro: ReturnType<typeof useCadastroObra> }) {
  const navigate = useNavigate();
  const { formulario, clientes: listaClientes, catalogo, selecionarCliente, enviar, ocupado, clienteIdSelecionado } = cadastro;
  const { register, control, formState: { errors } } = formulario;
  const baseId = useId();
  const clienteSelectId = `${baseId}-cliente`;
  const clienteNomeId = `${baseId}-cliente-nome`;
  const cidadeId = `${baseId}-cidade`;
  const enderecoId = `${baseId}-endereco`;
  const categoriaId = `${baseId}-categoria`;
  const paineisId = `${baseId}-paineis`;
  const inversoresId = `${baseId}-inversores`;
  const descricaoId = `${baseId}-descricao`;
  const inicioId = `${baseId}-inicio`;
  const fimId = `${baseId}-fim`;
  const prazoId = `${baseId}-prazo`;
  return (
        <section className="flex-1 overflow-y-auto p-3 sm:p-6 flex justify-center bg-background-app custom-scrollbar">
          <div className="w-full max-w-3xl bg-surface rounded-xl border border-border-subtle overflow-hidden h-fit">
            <form onSubmit={enviar} className="p-4 sm:p-6 space-y-6" noValidate>
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                  <h2 className="text-sm font-semibold text-foreground">
                    1. Identificação do Cliente
                  </h2>

                  <Link
                    to="/clientes"
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border-subtle bg-surface-subtle hover:bg-muted text-xs font-medium text-foreground-secondary hover:text-foreground transition-colors w-fit"
                  >
                    <span>Gerenciar ou cadastrar cliente</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 rounded-xl border border-border-subtle bg-surface-subtle p-4">
                  <div className="md:col-span-2 space-y-1.5">
                    <label htmlFor={clienteSelectId} className="text-xs font-medium text-foreground-secondary block">
                      Selecione o Cliente <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <SelectCampo
                      id={clienteSelectId}
                      valor={clienteIdSelecionado ? String(clienteIdSelecionado) : ""}
                      onChange={(valor) => selecionarCliente(valor ? Number(valor) : 0)}
                      opcoes={[
                        { valor: "", rotulo: "Selecione um cliente" },
                        ...listaClientes.map((c) => ({
                          valor: String(c.id),
                          rotulo: c.cidade ? `${c.nome} — ${c.cidade}` : c.nome,
                        })),
                      ]}
                      tamanho="md"
                      invalido={!!errors.clienteId}
                      ariaDescribedBy={errors.clienteId ? `${clienteSelectId}-erro` : undefined}
                      className="h-11 rounded-lg bg-surface border-border-strong px-3 text-foreground"
                    />
                    {errors.clienteId?.message && (
                      <p id={`${clienteSelectId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.clienteId.message}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label htmlFor={clienteNomeId} className="text-xs font-medium text-foreground-secondary block">
                      Nome / Razão Social <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <input
                      id={clienteNomeId}
                      type="text"
                      required
                      readOnly
                      aria-invalid={!!errors.clienteNome}
                      aria-describedby={errors.clienteNome ? `${clienteNomeId}-erro` : undefined}
                      className="w-full h-11 rounded-lg border border-border-subtle bg-muted px-3 text-sm text-muted-foreground cursor-not-allowed"
                      {...register("clienteNome")}
                    />
                    {errors.clienteNome?.message && (
                      <p id={`${clienteNomeId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.clienteNome.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={cidadeId} className="text-xs font-medium text-foreground-secondary block">
                      Cidade
                    </label>
                    <input
                      id={cidadeId}
                      type="text"
                      placeholder="Ex: Campinas / SP"
                      aria-invalid={!!errors.cidade}
                      aria-describedby={errors.cidade ? `${cidadeId}-erro` : undefined}
                      className={CLASSE_CONTROLE_PAINEL}
                      {...register("cidade")}
                    />
                    {errors.cidade?.message && (
                      <p id={`${cidadeId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.cidade.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={enderecoId} className="text-xs font-medium text-foreground-secondary block">
                      Endereço da Obra <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <input
                      id={enderecoId}
                      type="text"
                      required
                      placeholder="Rua, número, bairro..."
                      aria-invalid={!!errors.endereco}
                      aria-describedby={errors.endereco ? `${enderecoId}-erro` : undefined}
                      className={CLASSE_CONTROLE_PAINEL}
                      {...register("endereco")}
                    />
                    {errors.endereco?.message && (
                      <p id={`${enderecoId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.endereco.message}
                      </p>
                    )}
                  </div>
                </div>
              </section>
              <section className="pt-4 border-t border-border-subtle space-y-4">
                <h2 className="text-sm font-semibold text-foreground">
                  2. Dimensionamento e Categoria
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor={categoriaId} className="text-xs font-medium text-foreground-secondary block">
                      Categoria da Obra <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <Controller
                      name="categoria"
                      control={control}
                      render={({ field }) => (
                        <SelectCampo
                          id={categoriaId}
                          valor={field.value}
                          onChange={field.onChange}
                          opcoes={OPCOES_CATEGORIA}
                          tamanho="md"
                          invalido={!!errors.categoria}
                          ariaDescribedBy={errors.categoria ? `${categoriaId}-erro` : undefined}
                          className="h-11 rounded-lg border-border-strong px-3 text-foreground"
                          ref={field.ref}
                        />
                      )}
                    />
                    {errors.categoria?.message && (
                      <p id={`${categoriaId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.categoria.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={paineisId} className="text-xs font-medium text-foreground-secondary block">
                      Quantidade de Painéis <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <input
                      id={paineisId}
                      type="number"
                      placeholder="Ex: 45"
                      min={1}
                      required
                      aria-invalid={!!errors.quantidadePaineis}
                      aria-describedby={errors.quantidadePaineis ? `${paineisId}-erro` : undefined}
                      className={`${CLASSE_CONTROLE_OBRA} font-mono tabular-nums`}
                      {...register("quantidadePaineis")}
                    />
                    {errors.quantidadePaineis?.message && (
                      <p id={`${paineisId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.quantidadePaineis.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={inversoresId} className="text-xs font-medium text-foreground-secondary block">
                      Inversores
                    </label>
                    <input
                      id={inversoresId}
                      type="number"
                      placeholder="Ex: 1"
                      min={0}
                      aria-invalid={!!errors.quantidadeInversores}
                      aria-describedby={errors.quantidadeInversores ? `${inversoresId}-erro` : undefined}
                      className={`${CLASSE_CONTROLE_OBRA} font-mono tabular-nums`}
                      {...register("quantidadeInversores")}
                    />
                    {errors.quantidadeInversores?.message && (
                      <p id={`${inversoresId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.quantidadeInversores.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor={descricaoId} className="text-xs font-medium text-foreground-secondary block">
                    Descrição / Observações da obra
                  </label>
                  <textarea
                    id={descricaoId}
                    rows={2}
                    placeholder="Tipo de telhado, padrão elétrico ou restrições de acesso..."
                    className="w-full rounded-lg border border-border-strong bg-surface-subtle focus:bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 transition-colors"
                    {...register("descricao")}
                  />
                </div>
              </section>
              <section className="pt-4 border-t border-border-subtle space-y-4">
                <h2 className="text-sm font-semibold text-foreground">
                  3. Contrato e Cronograma Estimado
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor={inicioId} className="text-xs font-medium text-foreground-secondary block">
                      Data de Início Estimada <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <Controller
                      name="dataInicioEstimada"
                      control={control}
                      render={({ field }) => (
                        <DatePickerBR
                          id={inicioId}
                          valor={field.value ?? ""}
                          onChange={(iso) => {
                            field.onChange(iso);
                            field.onBlur();
                          }}
                          invalido={!!errors.dataInicioEstimada}
                          ariaDescribedBy={errors.dataInicioEstimada ? `${inicioId}-erro` : undefined}
                          className="h-11 text-sm bg-surface-subtle"
                        />
                      )}
                    />
                    {errors.dataInicioEstimada?.message && (
                      <p id={`${inicioId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.dataInicioEstimada.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={fimId} className="text-xs font-medium text-foreground-secondary block">
                      Data de Término Estimada <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <Controller
                      name="dataFimEstimada"
                      control={control}
                      render={({ field }) => (
                        <DatePickerBR
                          id={fimId}
                          valor={field.value ?? ""}
                          onChange={(iso) => {
                            field.onChange(iso);
                            field.onBlur();
                          }}
                          invalido={!!errors.dataFimEstimada}
                          ariaDescribedBy={errors.dataFimEstimada ? `${fimId}-erro` : undefined}
                          className="h-11 text-sm bg-surface-subtle"
                        />
                      )}
                    />
                    {errors.dataFimEstimada?.message && (
                      <p id={`${fimId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.dataFimEstimada.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={prazoId} className="text-xs font-medium text-foreground-secondary block">
                      Prazo Contratual (Dias) <span aria-hidden="true" className="text-destructive">*</span>
                    </label>
                    <input
                      id={prazoId}
                      type="number"
                      placeholder="Ex: 30"
                      min={1}
                      required
                      aria-invalid={!!errors.prazoContratualDias}
                      aria-describedby={errors.prazoContratualDias ? `${prazoId}-erro` : undefined}
                      className={`${CLASSE_CONTROLE_OBRA} font-mono tabular-nums`}
                      {...register("prazoContratualDias")}
                    />
                    {errors.prazoContratualDias?.message && (
                      <p id={`${prazoId}-erro`} className="text-xs text-destructive font-medium">
                        {errors.prazoContratualDias.message}
                      </p>
                    )}
                  </div>
                </div>
              </section>
              <div className="pt-4 border-t border-border-subtle flex flex-col-reverse sm:flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void navigate("/kanban")}
                  disabled={ocupado}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={ocupado || catalogo.isLoading || catalogo.isError || listaClientes.length === 0}
                  className="min-w-36"
                >
                  {ocupado ? (
                    <>
                      <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
                      <span>Cadastrando...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Salvar Obra</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </section>
  );
}

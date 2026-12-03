import { NOMES_PERFIS, ROTULOS_PERFIS } from "@/shared/constants/perfis";
import { cn } from "@/shared/lib/utils";
import { useContextoUsuario } from "../hooks/useContextoUsuario";
import { erroDaSessaoAnterior } from "@/shared/lib/sessaoOperacao";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiErro } from "@/shared/api/api";
import type { FormularioCadastroProps } from "../types/gestaoUsuarios";
import { BotaoVisibilidadeSenha } from "@/shared/components/ui/BotaoVisibilidadeSenha";
import { Input } from "@/shared/components/ui/Input";
import { Button } from "@/shared/components/ui/Button";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { cadastroUsuarioSchema } from "../types/usuarios";
import type { CadastroUsuarioEntrada, CadastroUsuarioDados } from "../types/usuarios";
import { useCriarUsuario } from "../hooks/useUsuarios";

const VALORES_INICIAIS: CadastroUsuarioEntrada = {
  nome: "", email: "", senha: "", perfil: "",
};
const OPCOES_PERFIL = [
  { valor: "", rotulo: "Selecionar perfil" },
  ...NOMES_PERFIS.map((nomePerfil) => ({ valor: nomePerfil, rotulo: ROTULOS_PERFIS[nomePerfil] })),
];
const CLASSE_LABEL = "block text-sm font-medium text-foreground-secondary";

export default function FormularioCadastrarUsuario({ onConcluido, onOcupado, onSemPermissao, emModal = false, onCancelar }: FormularioCadastroProps) {
  const capturarContexto = useContextoUsuario();
  const [semPermissao, setSemPermissao] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [focoPendente, setFocoPendente] = useState(false);
  const travaEnvio = useRef(false);
  const form = useForm<CadastroUsuarioEntrada, undefined, CadastroUsuarioDados>({
    resolver: zodResolver(cadastroUsuarioSchema),
    defaultValues: VALORES_INICIAIS,
    mode: "onSubmit",
    reValidateMode: "onChange",
  });
  const { register, control, handleSubmit, reset, setError, setFocus,
    formState: { errors, isSubmitting } } = form;
  const cadastro = useCriarUsuario();
  function negarAcesso() { reset(VALORES_INICIAIS); setMostrarSenha(false); setSemPermissao(true); onSemPermissao?.(); }
  const ocupado = isSubmitting || cadastro.isPending;
  useEffect(() => { onOcupado?.(ocupado); }, [ocupado, onOcupado]);

  useEffect(() => {
    if (!focoPendente || ocupado) return;
    const frame = requestAnimationFrame(() => {
      setFocus("nome");
      setFocoPendente(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [focoPendente, ocupado, setFocus]);

  async function enviar(dados: CadastroUsuarioDados) {
    const vigente = capturarContexto();
    let erroObsoleto = false;
    try {
      await cadastro.mutateAsync(dados);
      if (!vigente()) { erroObsoleto = true; return; }
      toast.success("Usuário cadastrado com sucesso.");
      if (onConcluido) { onConcluido(); return; }
      reset(VALORES_INICIAIS);
      setMostrarSenha(false);
      setFocoPendente(true);
    } catch (erro) {
      if (!vigente() || erroDaSessaoAnterior(erro)) { erroObsoleto = true; return; }
      if (erro instanceof ApiErro) {
        if (erro.status === 401) return;
        if (erro.status === 409 && erro.codigo === "EMAIL_ALREADY_EXISTS") {
          setError("email", { type: "server", message: "Este e-mail já está cadastrado." });
          return;
        }
        if (erro.status === 404 || erro.status === 405) {
          toast.error("Cadastro de usuários indisponível no momento.");
          return;
        }
        if (erro.status === 400 && erro.codigo === "VALIDATION_ERROR") {
          toast.error("Verifique os dados informados e tente novamente.");
          return;
        }
        if (erro.status === 403) {
          negarAcesso();
          toast.error("Você não tem permissão para cadastrar usuários.");
          return;
        }
        if (erro.codigo === "NETWORK_ERROR") {
          toast.error("Não foi possível conectar ao servidor.");
          return;
        }
      }
      toast.error("Não foi possível confirmar o cadastro. Tente novamente.");
    } finally {
      if (!erroObsoleto && vigente()) cadastro.reset();
    }
  }

  async function submeter(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (travaEnvio.current) return;
    travaEnvio.current = true;
    setFocoPendente(false);
    const vigente = capturarContexto();
    try {
      await handleSubmit(enviar)(evento);
    } catch {
      if (!vigente()) return;
      toast.error("Não foi possível confirmar o cadastro. Tente novamente.");
    } finally {
      travaEnvio.current = false;
    }
  }

  if (semPermissao) return <p role="alert" className="p-4 text-destructive">Você não tem permissão para cadastrar usuários.</p>;
  return (
    <form
      noValidate
      onSubmit={(evento) => void submeter(evento)}
      className={cn(
        "w-full",
        emModal ? "p-5" : "mx-auto max-w-xl rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
      )}
    >
      <fieldset disabled={ocupado} className="min-w-0 space-y-4">
        <legend className="sr-only">Dados do usuário</legend>
        <Input
          id="usuario-nome"
          label="Nome completo"
          placeholder="Ex.: Mariana Costa"
          autoComplete="off"
          className="h-11 py-0"
          required
          {...register("nome")}
          error={errors.nome?.message}
        />
        <Input
          id="usuario-email"
          type="email"
          label="E-mail"
          placeholder="nome@zl.com.br"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 py-0"
          required
          {...register("email")}
          error={errors.email?.message}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
          <div className="space-y-1.5">
            <label htmlFor="usuario-perfil" className={CLASSE_LABEL}>Perfil de acesso</label>
            <Controller
              name="perfil"
              control={control}
              render={({ field }) => (
                <SelectCampo
                  id="usuario-perfil"
                  valor={field.value}
                  onChange={field.onChange}
                  opcoes={OPCOES_PERFIL}
                  tamanho="md"
                  invalido={!!errors.perfil}
                  ariaDescribedBy={errors.perfil ? "usuario-perfil-erro" : undefined}
                  className="h-11 rounded-lg px-3.5"
                  ref={field.ref}
                />
              )}
            />
            {errors.perfil && (
              <p id="usuario-perfil-erro" className="text-xs text-destructive">
                {errors.perfil.message}
              </p>
            )}
          </div>
          <Input
            id="usuario-senha"
            type={mostrarSenha ? "text" : "password"}
            label="Senha inicial"
            placeholder="Mínimo 8 caracteres"
            autoComplete="new-password"
            required
            className="h-11 py-0 pr-14"
            {...register("senha")}
            error={errors.senha?.message}
            acaoDireita={
              <BotaoVisibilidadeSenha
                visivel={mostrarSenha}
                onAlternar={() => setMostrarSenha((visivel) => !visivel)}
                disabled={ocupado}
              />
            }
          />
        </div>
        <div className="pt-3 border-t border-border-subtle flex items-center justify-end gap-2">
          {onCancelar && (
            <Button type="button" variant="outline" onClick={onCancelar} disabled={ocupado} className="h-10">
              Cancelar
            </Button>
          )}
          <Button type="submit" disabled={ocupado} className="h-10 w-full sm:w-auto" aria-busy={ocupado}>
            {ocupado && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
            {ocupado ? "Cadastrando usuário..." : "Cadastrar usuário"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

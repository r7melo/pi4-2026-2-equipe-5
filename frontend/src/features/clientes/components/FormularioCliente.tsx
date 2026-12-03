import { Save } from "lucide-react";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Input } from "@/shared/components/ui/Input";
import { Button } from "@/shared/components/ui/Button";
import { LIMITES_CLIENTE } from "../lib/validacaoCliente";
import type { useEditorCliente } from "../hooks/useEditorCliente";

export function FormularioCliente({ editor }: { editor: ReturnType<typeof useEditorCliente> }) {
  const { dados, ids, erroCampo, salvando, emEdicao, alterarCampo, salvar, fechar } = editor;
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
            Identificação
          </p>

          <Input
            id={ids.nome}
            label="Nome completo ou Razão Social"
            required
            autoFocus
            maxLength={LIMITES_CLIENTE.nome}
            placeholder="Ex: Rede Alfa Supermercados"
            value={dados.nome}
            onChange={(e) => alterarCampo("nome", e.target.value)}
            error={erroCampo?.campo === "nome" ? erroCampo.mensagem : undefined}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              id={ids.cpfCnpj}
              label="CPF / CNPJ"
              required
              inputMode="numeric"
              maxLength={18}
              placeholder="000.000.000-00 ou 00.000.000/0000-00"
              className="font-mono tabular-nums"
              value={dados.cpfCnpj}
              onChange={(e) => alterarCampo("cpfCnpj", e.target.value)}
              error={erroCampo?.campo === "cpfCnpj" ? erroCampo.mensagem : undefined}
            />

            <Input
              id={ids.telefone}
              label="Telefone / WhatsApp"
              inputMode="tel"
              maxLength={LIMITES_CLIENTE.telefone}
              placeholder="(88) 99999-0000"
              className="font-mono tabular-nums"
              value={dados.telefone}
              onChange={(e) => alterarCampo("telefone", e.target.value)}
              error={erroCampo?.campo === "telefone" ? erroCampo.mensagem : undefined}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-border-subtle space-y-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Contato e localização
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              id={ids.cidade}
              label="Cidade"
              maxLength={LIMITES_CLIENTE.cidade}
              placeholder="Ex: Crateús"
              value={dados.cidade}
              onChange={(e) => alterarCampo("cidade", e.target.value)}
              error={erroCampo?.campo === "cidade" ? erroCampo.mensagem : undefined}
            />

            <Input
              id={ids.email}
              type="email"
              label="E-mail"
              maxLength={LIMITES_CLIENTE.email}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="contato@empresa.com.br"
              value={dados.email}
              onChange={(e) => alterarCampo("email", e.target.value)}
              error={erroCampo?.campo === "email" ? erroCampo.mensagem : undefined}
            />
          </div>

          <Input
            id={ids.endereco}
            label="Endereço completo"
            maxLength={LIMITES_CLIENTE.endereco}
            placeholder="Ex: Av. Sargento Hermínio, 1200 - Centro"
            value={dados.endereco}
            onChange={(e) => alterarCampo("endereco", e.target.value)}
            error={erroCampo?.campo === "endereco" ? erroCampo.mensagem : undefined}
          />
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
                : "Cadastrar cliente"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

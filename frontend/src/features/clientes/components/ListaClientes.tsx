import { Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/shared/components/ui/Badge";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { formatarCpfCnpj } from "@/shared/lib/validacoesDocumento";
import type { Cliente } from "@/shared/types/clientes";

interface AcoesClienteProps {
  cliente: Cliente;
  onEditar: (cliente: Cliente) => void;
  onExcluir: (cliente: Cliente) => void;
}

function AcoesCliente({ cliente, onEditar, onExcluir }: AcoesClienteProps) {
  const qtdObras = cliente.quantidadeObras ?? 0;
  return <>
    <IconActionButton size="sm" onClick={() => onEditar(cliente)}
      title={`Editar ${cliente.nome}`} label={`Editar ${cliente.nome}`}>
      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
    </IconActionButton>
    <IconActionButton size="sm" tone="destructive"
      onClick={() => onExcluir(cliente)}
      title={qtdObras > 0 ? `Cliente possui ${qtdObras} obra(s) vinculada(s)` : `Excluir ${cliente.nome}`}
      label={`Excluir ${cliente.nome}`}>
      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
    </IconActionButton>
  </>;
}

interface ListaClientesProps {
  clientes: Cliente[];
  desktop: boolean;
  podeGerenciar: boolean;
  onEditar: (cliente: Cliente) => void;
  onExcluir: (cliente: Cliente) => void;
}

export function ListaClientes({ clientes, desktop, podeGerenciar, onEditar, onExcluir }: ListaClientesProps) {
  return (
    <div className="bg-surface border border-border-subtle rounded-xl overflow-hidden">
      {desktop ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-subtle border-b border-border-subtle text-xs font-semibold text-muted-foreground">
                <th scope="col" className="py-2.5 px-4">Cliente</th>
                <th scope="col" className="py-2.5 px-4">CPF / CNPJ</th>
                <th scope="col" className="py-2.5 px-4">Cidade / Endereço</th>
                <th scope="col" className="py-2.5 px-4">Contato</th>
                <th scope="col" className="py-2.5 px-4 text-right">Obras</th>
                {podeGerenciar && (
                  <th scope="col" className="py-2.5 px-4 text-right">Ações</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-sm">
              {clientes.map((cliente) => {
                const qtdObras = cliente.quantidadeObras ?? 0;
                return (
                  <tr
                    key={cliente.id}
                    className="transition-colors hover:bg-surface-subtle/50"
                  >
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-foreground leading-tight">
                        {cliente.nome}
                      </p>
                      {cliente.email && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {cliente.email}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-foreground-secondary tabular-nums whitespace-nowrap">
                      {cliente.cpfCnpj ? formatarCpfCnpj(cliente.cpfCnpj) : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-foreground-secondary">
                      <p className="text-xs font-medium text-foreground">
                        {cliente.cidade || "—"}
                      </p>
                      {cliente.endereco && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">
                          {cliente.endereco}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {cliente.telefone || "—"}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-foreground tabular-nums">
                      {qtdObras}
                    </td>
                    {podeGerenciar && (
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                            <AcoesCliente cliente={cliente} onEditar={onEditar} onExcluir={onExcluir} />
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul aria-label="Lista de clientes" className="divide-y divide-border-subtle">
          {clientes.map((cliente) => {
            const qtdObras = cliente.quantidadeObras ?? 0;
            return (
              <li key={cliente.id} className="p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {cliente.nome}
                    </p>
                    <p className="text-[11px] font-mono text-muted-foreground tabular-nums">
                      {cliente.cpfCnpj ? formatarCpfCnpj(cliente.cpfCnpj) : "—"}
                    </p>
                  </div>
                  <Badge variante="neutral" tamanho="xs" className="tabular-nums">
                    {qtdObras} {qtdObras === 1 ? "obra" : "obras"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate">
                    {cliente.cidade || "—"}
                    {cliente.telefone ? ` · ${cliente.telefone}` : ""}
                  </span>
                  {podeGerenciar && (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <AcoesCliente cliente={cliente} onEditar={onEditar} onExcluir={onExcluir} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

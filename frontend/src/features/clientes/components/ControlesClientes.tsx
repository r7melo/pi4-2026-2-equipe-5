import { Plus } from "lucide-react";
import PageHeader from "@/shared/components/ui/PageHeader";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { SearchInput } from "@/shared/components/ui/SearchInput";

interface ControlesClientesProps {
  busca: string;
  onBuscaChange: (busca: string) => void;
  quantidade: number;
  exibirQuantidade: boolean;
  desktop: boolean;
  podeGerenciar: boolean;
  onNovo: () => void;
}

export function ControlesClientes({ busca, onBuscaChange, quantidade, exibirQuantidade, desktop, podeGerenciar, onNovo }: ControlesClientesProps) {
  return (
    <PageHeader
      title="Clientes"
      badge={
        exibirQuantidade ? (
          <Badge variante="neutral" className="hidden sm:inline-flex font-medium tabular-nums">
            {quantidade} {quantidade === 1 ? "cliente" : "clientes"}
          </Badge>
        ) : undefined
      }
      extraRow={
        !desktop ? (
          <div className="basis-full w-full pt-1.5 border-t border-border-subtle/60">
            <SearchInput
              valor={busca}
              onChange={onBuscaChange}
              placeholder="Buscar cliente por nome, cidade ou CPF/CNPJ..."
              ariaLabel="Buscar cliente por nome, cidade ou CPF/CNPJ"
              tamanho="xs"
              className="w-full"
            />
          </div>
        ) : undefined
      }
    >
      {desktop && (
        <SearchInput
          valor={busca}
          onChange={onBuscaChange}
          placeholder="Buscar cliente por nome, cidade ou CPF/CNPJ..."
          ariaLabel="Buscar cliente por nome, cidade ou CPF/CNPJ"
          tamanho="xs"
          className="w-56"
        />
      )}
      {podeGerenciar && (
        <Button
          size="sm"
          onClick={onNovo}
          className="controle-compacto h-7 py-0 px-2.5 gap-1 text-xs font-medium shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="sm:hidden">Novo</span>
          <span className="hidden sm:inline">Novo cliente</span>
        </Button>
      )}
    </PageHeader>
  );
}

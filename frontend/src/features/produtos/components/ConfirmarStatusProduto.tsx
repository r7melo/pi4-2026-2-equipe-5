import { useRef } from "react";
import type { Produto } from "@/shared/types/produtos";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { deveExibirErroLocal } from "@/shared/lib/sessaoOperacao";
import { useEditarProduto } from "../hooks/useProdutos";
import { extrairMensagemErroProduto } from "../services/produtos";

interface ConfirmarStatusProdutoProps {
  produto: Produto;
  onFechar: () => void;
  onSucesso: (mensagem: string) => void;
}

export function ConfirmarStatusProduto({ produto, onFechar, onSucesso }: ConfirmarStatusProdutoProps) {
  const editar = useEditarProduto();
  const enviando = useRef(false);

  function confirmar() {
    if (editar.isPending || enviando.current) return;
    enviando.current = true;
    const proximoAtivo = !produto.ativo;
    editar.mutate({ id: produto.id, payload: { ativo: proximoAtivo } }, {
      onSuccess: () => {
        onSucesso(proximoAtivo
          ? `Produto "${produto.nome}" reativado no catálogo.`
          : `Produto "${produto.nome}" inativado. Ele não aparecerá em novas solicitações.`);
        onFechar();
      },
      onSettled: () => { enviando.current = false; },
    });
  }

  return (
    <ConfirmDialog
      isOpen
      onClose={() => { if (!enviando.current) onFechar(); }}
      onConfirm={confirmar}
      isLoading={editar.isPending}
      variant={produto.ativo ? "warning" : "info"}
      titulo={produto.ativo ? "Inativar produto do catálogo?" : "Reativar produto no catálogo?"}
      descricao={produto.ativo
        ? `O produto "${produto.nome}" deixará de aparecer na seleção de novas solicitações de material, sem alterar os registros históricos já vinculados às obras.`
        : `O produto "${produto.nome}" voltará a ficar disponível para novas solicitações de material nas obras.`}
      labelConfirmar={produto.ativo ? "Inativar produto" : "Reativar produto"}
      conteudo={editar.error && deveExibirErroLocal(editar.error) ? (
        <AlertBanner variante="destructive">
          {extrairMensagemErroProduto(editar.error, "Não foi possível alterar o status do produto.")}
        </AlertBanner>
      ) : undefined}
    />
  );
}

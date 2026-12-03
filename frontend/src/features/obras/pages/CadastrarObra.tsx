import { useNavigate } from "react-router-dom";
import { Building2 } from "lucide-react";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { useCadastroObra } from "../hooks/useCadastroObra";
import { FormularioCadastroObra } from "../components/FormularioCadastroObra";

export default function CadastrarObra() {
  const navigate = useNavigate();
  const cadastro = useCadastroObra();
  const { catalogo, clientes: listaClientes } = cadastro;
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <PageHeader
        title="Nova Obra"
        subtitle="Cadastrar dados do cliente, dimensionamento e contrato"
        backTo="/kanban"
      />

      {catalogo.isLoading ? (
        <FeedbackLoading mensagem="Carregando clientes cadastrados..." />
      ) : catalogo.isError ? (
        <FeedbackErro
          mensagem={
            catalogo.error instanceof Error
              ? catalogo.error.message
              : "Não foi possível carregar os clientes cadastrados."
          }
          onTentarNovamente={() => void catalogo.refetch()}
        />
      ) : listaClientes.length === 0 ? (
        <EmptyState
          icone={Building2}
          titulo="Nenhum cliente cadastrado"
          descricao="Cadastre o cliente na Gestão de Clientes antes de abrir uma nova obra."
          acao={{
            label: "Cadastrar primeiro cliente",
            onClick: () => void navigate("/clientes"),
          }}
        />
      ) : (
        <FormularioCadastroObra cadastro={cadastro} />
      )}
    </div>
  );
}

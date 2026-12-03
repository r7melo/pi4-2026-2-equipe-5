import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import EmptyState from "@/shared/components/feedback/EmptyState";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import type { Cliente } from "@/shared/types/clientes";
import { useClientes } from "../hooks/useClientes";
import { extrairMensagemErroCliente } from "../services/clientes";
import { ControlesClientes } from "../components/ControlesClientes";
import { ListaClientes } from "../components/ListaClientes";
import { ConfirmarExclusaoCliente } from "../components/ConfirmarExclusaoCliente";
import { ModalCliente } from "../components/ModalCliente";

type DialogoCliente =
  | { tipo: "fechado" }
  | { tipo: "cadastro" }
  | { tipo: "edicao"; cliente: Cliente }
  | { tipo: "exclusao"; cliente: Cliente };

export default function Clientes() {
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeGerenciar = perfil === "Administrador" || perfil === "Engenharia";

  const [busca, setBusca] = useState("");
  const buscaDebounced = useDeferredValue(busca);
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(min-width: 1024px)");
    const atualizar = () => setDesktop(media.matches);
    atualizar();
    media.addEventListener("change", atualizar);
    return () => media.removeEventListener("change", atualizar);
  }, []);

  const [dialogo, setDialogo] = useState<DialogoCliente>({ tipo: "fechado" });
  const origemFoco = useRef<HTMLElement | null>(null);
  const [avisoOperacao, setAvisoOperacao] = useState<{
    tipo: "sucesso" | "erro";
    texto: string;
  } | null>(null);

  const { data, isLoading, isError, error, refetch } = useClientes({
    nome: buscaDebounced,
    page: 1,
    pageSize: 100,
  });

  const clientes = data?.itens ?? [];
  function abrirDialogo(proximo: DialogoCliente) {
    // WebKit não foca botões ao clicar; o diálogo precisa registrar seu acionador.
    origemFoco.current?.focus({ preventScroll: true });
    setDialogo(proximo);
  }
  const abrirNovoCliente = () => abrirDialogo({ tipo: "cadastro" });
  const abrirEdicaoCliente = (cliente: Cliente) => abrirDialogo({ tipo: "edicao", cliente });

  const possuiBuscaAtiva = Boolean(busca.trim());

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-background-app"
      onClickCapture={evento => {
        if (dialogo.tipo === "fechado" && evento.target instanceof Element) {
          origemFoco.current = evento.target.closest("button");
        }
      }}
    >
      <ControlesClientes
        busca={busca} onBuscaChange={setBusca} quantidade={clientes.length}
        exibirQuantidade={!isLoading && !isError} desktop={desktop}
        podeGerenciar={podeGerenciar} onNovo={abrirNovoCliente}
      />

      <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 max-w-[1440px] w-full mx-auto">
        {avisoOperacao && (
          <AlertBanner
            variante={avisoOperacao.tipo === "erro" ? "destructive" : "success"}
            className="px-4 py-2.5 text-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <span>{avisoOperacao.texto}</span>
              <button
                type="button"
                onClick={() => setAvisoOperacao(null)}
                className="text-xs font-semibold underline cursor-pointer shrink-0"
              >
                Dispensar
              </button>
            </div>
          </AlertBanner>
        )}

        {isLoading ? (
          <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
            <FeedbackLoading mensagem="Carregando cadastro de clientes..." />
          </div>
        ) : isError ? (
          <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
            <FeedbackErro
              mensagem={extrairMensagemErroCliente(
                error,
                "Não foi possível carregar os clientes."
              )}
              onTentarNovamente={() => void refetch()}
            />
          </div>
        ) : clientes.length === 0 ? (
          <div className="bg-surface border border-border-subtle rounded-xl min-h-[280px] flex">
            <EmptyState
              icone={Building2}
              titulo={
                possuiBuscaAtiva
                  ? "Nenhum cliente encontrado para a busca informada"
                  : "Nenhum cliente cadastrado"
              }
              descricao={
                possuiBuscaAtiva
                  ? "Verifique o termo digitado ou limpe o campo de busca para listar todos os clientes."
                  : "Cadastre os clientes para vinculá-los rapidamente na abertura de obras."
              }
              acao={
                possuiBuscaAtiva
                  ? {
                      label: "Limpar busca",
                      onClick: () => setBusca(""),
                    }
                  : podeGerenciar
                    ? {
                        label: "Cadastrar primeiro cliente",
                        onClick: abrirNovoCliente,
                      }
                    : undefined
              }
            />
          </div>
        ) : (
          <ListaClientes
            clientes={clientes} desktop={desktop} podeGerenciar={podeGerenciar}
            onEditar={abrirEdicaoCliente}
            onExcluir={cliente => abrirDialogo({ tipo: "exclusao", cliente })}
          />
        )}
      </div>

      {(dialogo.tipo === "cadastro" || dialogo.tipo === "edicao") && (
        <ModalCliente
          key={dialogo.tipo === "edicao" ? dialogo.cliente.id : "novo"}
          clienteEdicao={dialogo.tipo === "edicao" ? dialogo.cliente : undefined}
          onClose={() => setDialogo({ tipo: "fechado" })}
          onSucesso={texto => setAvisoOperacao({ tipo: "sucesso", texto })}
        />
      )}
      {dialogo.tipo === "exclusao" && (
        <ConfirmarExclusaoCliente
          cliente={dialogo.cliente}
          onClose={() => setDialogo({ tipo: "fechado" })}
          onResultado={setAvisoOperacao}
        />
      )}
    </div>
  );
}

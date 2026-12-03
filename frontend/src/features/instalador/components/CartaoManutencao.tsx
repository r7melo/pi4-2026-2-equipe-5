import { useId, useRef, useState } from "react";
import { Navigation, MapPin, CheckCircle2, MessageSquare } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { useComentarManutencao, useConcluirManutencao } from "../hooks/useInstalador";
import { LIMITE_CARACTERES_MANUTENCAO, validarComentarioManutencao, validarConclusaoManutencao } from "../lib/validacaoManutencao";
import { abrirRotaMapa } from "../lib/abrirRotaMapa";
import { extrairMensagemErroInstalador } from "../services/instalador";
import type { ManutencaoInstalador, ComentarioManutencaoResposta } from "@/shared/types/instalador";
const COMENTARIOS_VAZIOS: ComentarioManutencaoResposta[] = [];

function formatarDataHoraBR(iso?: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const data = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
  return `${data} às ${hora}`;
}

interface CartaoManutencaoProps {
  manutencao: ManutencaoInstalador;
  comentariosSessao: ComentarioManutencaoResposta[];
  onComentarioRegistrado: (manutencaoId: number, comentario: ComentarioManutencaoResposta) => void;
  onConcluidaSucesso: (mensagem: string) => void;
}

export function CartaoManutencao({
  manutencao,
  comentariosSessao = COMENTARIOS_VAZIOS,
  onComentarioRegistrado,
  onConcluidaSucesso,
}: CartaoManutencaoProps) {
  const [painelAtivo, setPainelAtivo] = useState<"nenhum" | "concluir" | "comentar">("nenhum");
  const [servicoExecutado, setServicoExecutado] = useState("");
  const [erroConcluir, setErroConcluir] = useState<string | null>(null);
  const [comentarioTexto, setComentarioTexto] = useState("");
  const [erroComentar, setErroComentar] = useState<string | null>(null);

  const concluirMutation = useConcluirManutencao();
  const comentarMutation = useComentarManutencao();
  const enviandoConcluirRef = useRef(false);
  const enviandoComentarRef = useRef(false);

  const baseId = useId();
  const servicoId = `${baseId}-servico`;
  const servicoErroId = `${baseId}-servico-erro`;
  const comentarioId = `${baseId}-comentario`;
  const comentarioErroId = `${baseId}-comentario-erro`;

  const concluida = manutencao.status === "Concluida";
  const dataConclusaoFormatada = formatarDataHoraBR(manutencao.dataConclusao);

  const handleConcluir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (concluirMutation.isPending || enviandoConcluirRef.current) return;

    const validacao = validarConclusaoManutencao(servicoExecutado);
    if (!validacao.ok) {
      setErroConcluir(validacao.mensagem);
      document.getElementById(servicoId)?.focus();
      return;
    }

    setErroConcluir(null);
    enviandoConcluirRef.current = true;
    try {
      await concluirMutation.mutateAsync({
        id: manutencao.id,
        payload: { servicoExecutado: validacao.texto },
      });
      setServicoExecutado("");
      setPainelAtivo("nenhum");
      onConcluidaSucesso(`Manutenção de "${manutencao.clienteNome}" concluída.`);
    } catch (erro) {
      setErroConcluir(
        extrairMensagemErroInstalador(erro, "Não foi possível concluir a manutenção.")
      );
    } finally {
      enviandoConcluirRef.current = false;
    }
  };

  const handleComentar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comentarMutation.isPending || enviandoComentarRef.current) return;

    const validacao = validarComentarioManutencao(comentarioTexto);
    if (!validacao.ok) {
      setErroComentar(validacao.mensagem);
      document.getElementById(comentarioId)?.focus();
      return;
    }

    setErroComentar(null);
    enviandoComentarRef.current = true;
    try {
      const criado = await comentarMutation.mutateAsync({
        id: manutencao.id,
        payload: { descricao: validacao.texto },
      });
      setComentarioTexto("");
      onComentarioRegistrado(manutencao.id, criado);
      setPainelAtivo("nenhum");
    } catch (erro) {
      setErroComentar(
        extrairMensagemErroInstalador(erro, "Não foi possível enviar o comentário.")
      );
    } finally {
      enviandoComentarRef.current = false;
    }
  };

  return (
    <article className="bg-surface rounded-xl border border-border-subtle p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground leading-snug break-words">
            {manutencao.clienteNome}
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Atendimento pós-instalação
          </p>
        </div>
        <Badge
          variante={concluida ? "success" : "warning"}
          tamanho="sm"
          comBorda
        >
          {concluida ? "Concluída" : "Pendente"}
        </Badge>
      </div>

      <p className="text-xs text-foreground-secondary leading-relaxed break-words">
        {manutencao.descricao}
      </p>

      <div className="text-xs text-muted-foreground flex items-start gap-1.5">
        <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span className="leading-snug break-words">{manutencao.endereco}</span>
      </div>

      {concluida && dataConclusaoFormatada && (
        <p className="text-[11px] text-success font-medium">
          Concluída em {dataConclusaoFormatada}
        </p>
      )}

      {comentariosSessao.length > 0 && (
        <div className="rounded-lg bg-surface-subtle border border-border-subtle p-2.5 space-y-1.5">
          <p className="text-[11px] font-semibold text-foreground-muted">
            Observações registradas neste atendimento
          </p>
          <ul className="space-y-1">
            {comentariosSessao.map((c) => {
              const dataRegistro = formatarDataHoraBR(c.dataRegistro);
              return (
                <li key={c.id} className="text-xs text-foreground-secondary leading-snug">
                  • {c.descricao}
                  {dataRegistro ? (
                    <span className="text-[11px] text-muted-foreground ml-1.5">
                      ({dataRegistro})
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => abrirRotaMapa(manutencao.endereco)}
          className="text-xs"
        >
          <Navigation className="w-3.5 h-3.5" />
          Abrir Rota
        </Button>

        {!concluida && (
          <Button
            type="button"
            variant={painelAtivo === "concluir" ? "secondary" : "primary"}
            size="sm"
            onClick={() => {
              setErroConcluir(null);
              setPainelAtivo((prev) => (prev === "concluir" ? "nenhum" : "concluir"));
            }}
            className="text-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Concluir
          </Button>
        )}

        <Button
          type="button"
          variant={painelAtivo === "comentar" ? "secondary" : "outline"}
          size="sm"
          onClick={() => {
            setErroComentar(null);
            setPainelAtivo((prev) => (prev === "comentar" ? "nenhum" : "comentar"));
          }}
          className="text-xs"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Comentar
        </Button>
      </div>

      {painelAtivo === "concluir" && !concluida && (
        <form
          noValidate
          onSubmit={(e) => void handleConcluir(e)}
          className="pt-3 border-t border-border-subtle space-y-2.5"
        >
          <div className="space-y-1">
            <label htmlFor={servicoId} className="block text-xs font-semibold text-foreground-muted">
              Serviço executado <span className="text-destructive">*</span>
            </label>
            <textarea
              id={servicoId}
              rows={3}
              maxLength={LIMITE_CARACTERES_MANUTENCAO}
              required
              disabled={concluirMutation.isPending}
              aria-invalid={Boolean(erroConcluir)}
              aria-describedby={erroConcluir ? servicoErroId : undefined}
              value={servicoExecutado}
              onChange={(e) => {
                setServicoExecutado(e.target.value);
                if (erroConcluir) setErroConcluir(null);
              }}
              placeholder="Descreva o reparo ou troca realizada em campo..."
              className="w-full rounded-lg border border-border-strong bg-surface-subtle px-3 py-2 text-xs text-foreground placeholder-subtle-foreground focus:bg-surface focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25"
            />
            {erroConcluir && (
              <p id={servicoErroId} role="alert" className="text-xs font-medium text-destructive">
                {erroConcluir}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={concluirMutation.isPending}
              onClick={() => setPainelAtivo("nenhum")}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={concluirMutation.isPending}>
              {concluirMutation.isPending ? "Concluindo..." : "Confirmar Conclusão"}
            </Button>
          </div>
        </form>
      )}

      {painelAtivo === "comentar" && (
        <form
          noValidate
          onSubmit={(e) => void handleComentar(e)}
          className="pt-3 border-t border-border-subtle space-y-2.5"
        >
          <div className="space-y-1">
            <label htmlFor={comentarioId} className="block text-xs font-semibold text-foreground-muted">
              Observação técnica <span className="text-destructive">*</span>
            </label>
            <textarea
              id={comentarioId}
              rows={2}
              maxLength={LIMITE_CARACTERES_MANUTENCAO}
              required
              disabled={comentarMutation.isPending}
              aria-invalid={Boolean(erroComentar)}
              aria-describedby={erroComentar ? comentarioErroId : undefined}
              value={comentarioTexto}
              onChange={(e) => {
                setComentarioTexto(e.target.value);
                if (erroComentar) setErroComentar(null);
              }}
              placeholder="Ex: Cliente solicitou retorno na sexta ou peça adicional..."
              className="w-full rounded-lg border border-border-strong bg-surface-subtle px-3 py-2 text-xs text-foreground placeholder-subtle-foreground focus:bg-surface focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25"
            />
            {erroComentar && (
              <p id={comentarioErroId} role="alert" className="text-xs font-medium text-destructive">
                {erroComentar}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={comentarMutation.isPending}
              onClick={() => setPainelAtivo("nenhum")}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={comentarMutation.isPending}>
              {comentarMutation.isPending ? "Enviando..." : "Enviar Comentário"}
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}


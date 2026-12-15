import { useState } from "react";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import type { AtualizarCustosPayload, CardFinanceiro } from "@/shared/types/relatorios";
import { alternarTagFinanceira, COLUNAS_FINANCEIRO, TAGS_FINANCEIRO } from "../lib/quadroFinanceiro";

interface Props {
  card: CardFinanceiro;
  salvando: boolean;
  erro: boolean;
  onClose: () => void;
  onSalvar: (payload: AtualizarCustosPayload) => void;
}

export function ModalEditarCardFinanceiro({ card, salvando, erro, onClose, onSalvar }: Props) {
  const [coluna, setColuna] = useState(card.colunaFinanceira);
  const [tags, setTags] = useState(card.tags);
  const [liberada, setLiberada] = useState(card.liberadaParaObra);
  return (
    <Modal isOpen onClose={onClose} fecharBloqueado={salvando} titulo="Editar fluxo / tags" subtitulo={`Obra #${card.obraId} · ${card.clienteNome}`}>
      <form className="p-5 space-y-5" onSubmit={evento => {
        evento.preventDefault();
        if (!salvando) onSalvar({ colunaFinanceira: coluna, tags, liberadaParaObra: liberada });
      }}>
        <fieldset disabled={salvando} className="space-y-5 disabled:opacity-60">
          <div className="space-y-2">
            <label htmlFor="coluna-financeira" className="text-sm font-medium">Coluna financeira</label>
            <SelectCampo id="coluna-financeira" valor={coluna} onChange={setColuna} disabled={salvando} tamanho="md"
              opcoes={COLUNAS_FINANCEIRO.map(item => ({ valor: item.id, rotulo: item.titulo }))} className="w-full" />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium mb-2">Tags de status</legend>
            <p className="text-xs text-muted-foreground">Selecione todas as tags aplicáveis à obra.</p>
            <div className="flex flex-wrap gap-2">
              {TAGS_FINANCEIRO.map(tag => <button key={tag.id} type="button" aria-pressed={tags.includes(tag.id)}
                onClick={() => setTags(atuais => alternarTagFinanceira(atuais, tag.id))}
                className={`rounded-lg border-2 p-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${tags.includes(tag.id) ? "border-primary bg-primary/5" : "border-border-subtle"}`}>
                <Badge variante={tag.variante} className="whitespace-normal">{tag.rotulo}</Badge>
                <span className="ml-1 text-xs" aria-hidden="true">{tags.includes(tag.id) ? "✓" : "+"}</span>
              </button>)}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" role="switch" checked={liberada} onChange={evento => setLiberada(evento.target.checked)} className="h-4 w-4 accent-primary" />
            Liberada para obra
          </label>
        </fieldset>
        {erro && <AlertBanner variante="destructive">Não foi possível salvar. Suas alterações foram mantidas neste formulário para tentar novamente.</AlertBanner>}
        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button variant="outline" disabled={salvando} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar alterações"}</Button>
        </div>
      </form>
    </Modal>
  );
}

import { useState } from "react";
import type { Material } from "@/shared/types/materiais";

export function useSelecaoMateriais(materiais: Material[]) {
  const [ids, setIds] = useState<Set<number>>(new Set());
  const selecionados = materiais.filter(m => ids.has(m.id));
  const todosSelecionados = materiais.length > 0 && selecionados.length === materiais.length;
  const limparSelecao = () => setIds(new Set());
  const removerConcluidos = (concluidos: ReadonlySet<number>) => {
    setIds(atuais => new Set([...atuais].filter(id => !concluidos.has(id))));
  };
  const toggleSelecionarTodos = () => setIds(todosSelecionados ? new Set() : new Set(materiais.map(m => m.id)));
  const toggleSelecionarItem = (id: number) => setIds(atuais => {
    const next = new Set(atuais);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return { itensSelecionados: new Set(selecionados.map(m => m.id)), selecionados, todosSelecionados,
    temSelecao: selecionados.length > 0, limparSelecao, removerConcluidos, toggleSelecionarTodos, toggleSelecionarItem };
}

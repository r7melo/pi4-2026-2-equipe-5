import { obterObrasArmazenadas } from "./obras";
import { armazenamentoCenario } from "../core/estadoCenario";
import { lerDadosCenario } from "../core/estadoCenario";
import type { Material } from "@/shared/types/materiais";

// ─── MATERIAIS (RF-06) ───
const STORAGE_KEY_MAT = "mock_materiais";

export function obterMateriaisArmazenados(): Material[] { return lerDadosCenario<Material[]>("mock_materiais"); }

// A fila do Kanban consulta várias obras da mesma imagem; invalidar pelo conteúdo acompanha edições e reset.
let indiceLeitura: { raw: string | null; obras: Map<number, Material[]> } | undefined;
export function obterMateriaisDaObraArmazenados(obraId: number): Material[] {
  const raw = armazenamentoCenario.getItem(STORAGE_KEY_MAT);
  if (!indiceLeitura || indiceLeitura.raw !== raw) {
    const obras = new Map<number, Material[]>();
    for (const material of obterMateriaisArmazenados()) {
      if (material.obraId === undefined) continue;
      const lista = obras.get(material.obraId) ?? [];
      lista.push(material); obras.set(material.obraId, lista);
    }
    indiceLeitura = { raw, obras };
  }
  return structuredClone(indiceLeitura.obras.get(obraId) ?? []);
}

export function adicionarMaterialArmazenado(obraId: number, payload: Omit<Material, "id" | "obraId">): Material | undefined {
  if (!obterObrasArmazenadas().some(o => o.id === obraId)) return undefined;
  const materiais = obterMateriaisArmazenados();
  const novoId = materiais.reduce((acc, curr) => Math.max(acc, curr.id), 500) + 1;
  const novo: Material = { ...payload, id: novoId, obraId };
  const atualizados = [...materiais, novo];
  armazenamentoCenario.setItem(STORAGE_KEY_MAT, JSON.stringify(atualizados));
  return novo;
}

export function atualizarMaterialArmazenado(id: number, payload: Partial<Material>): Material | undefined {
  const materiais = obterMateriaisArmazenados();
  const idx = materiais.findIndex(m => m.id === id);
  if (idx === -1) return undefined;
  const atualizado = { ...materiais[idx], ...payload, id, obraId: materiais[idx].obraId };
  materiais[idx] = atualizado;
  armazenamentoCenario.setItem(STORAGE_KEY_MAT, JSON.stringify(materiais));
  return atualizado;
}

export function removerMaterialArmazenado(id: number): boolean {
  const materiais = obterMateriaisArmazenados();
  const novos = materiais.filter(m => m.id !== id);
  if (novos.length === materiais.length) return false;
  armazenamentoCenario.setItem(STORAGE_KEY_MAT, JSON.stringify(novos));
  return true;
}

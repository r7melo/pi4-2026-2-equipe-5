import { useState } from "react";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import type { Produto } from "@/shared/types/produtos";
import { validarFormularioMaterial, type CampoValidacaoMaterial, type FalhaValidacaoMaterial, type ValidadeInputMaterial } from "../lib/validacaoMaterial";
import type { DadosEditorMaterial } from "../lib/editorMaterial";

export function useEditorMaterial(material?: Material | null) {
  const [formProdutoId, setFormProdutoId] = useState<number | null>(material?.produtoId ?? null);
  const [formTipo, setFormTipo] = useState(material?.produtoNome ?? "");
  const [formQuantidade, setFormQuantidade] = useState(String(material?.quantidade ?? 1));
  const [formStatus, setFormStatus] = useState<StatusLogistico>(material?.statusLogistico ?? "EmSolicitacao");
  const [quantidadeUtilizada, setQuantidadeUtilizada] = useState(material?.quantidadeUtilizada == null ? "" : String(material.quantidadeUtilizada));
  const [falha, setFalha] = useState<FalhaValidacaoMaterial | null>(null);

  const reiniciar = (item?: Material | null) => {
    setFormProdutoId(item?.produtoId ?? null);
    setFormTipo(item?.produtoNome ?? "");
    setFormQuantidade(String(item?.quantidade ?? 1));
    setFormStatus(item?.statusLogistico ?? "EmSolicitacao");
    setQuantidadeUtilizada(item?.quantidadeUtilizada == null ? "" : String(item.quantidadeUtilizada));
    setFalha(null);
  };
  const limparFalhaCampo = (campo: CampoValidacaoMaterial) => setFalha(atual => atual?.campo === campo ? null : atual);
  const validar = (produtos: Produto[], validadeQuantidade?: ValidadeInputMaterial, incluirUtilizada = false): DadosEditorMaterial | null => {
    const resultado = validarFormularioMaterial({
      produtoId: formProdutoId,
      tipo: produtos.find(p => p.id === formProdutoId)?.nome ?? formTipo,
      quantidade: formQuantidade,
      ...(incluirUtilizada ? { quantidadeUtilizada } : {}),
      validadeQuantidade,
    });
    if (!resultado.ok) { setFalha(resultado.falha); return null; }
    setFalha(null);
    return { ...resultado, statusLogistico: formStatus };
  };
  return { formProdutoId, setFormProdutoId, formTipo, setFormTipo, formQuantidade, setFormQuantidade,
    formStatus, setFormStatus, quantidadeUtilizada, setQuantidadeUtilizada, falha, setFalha,
    reiniciar, limparFalhaCampo, validar };
}

import { expect, it } from "vitest";
import { descartarAcervoObsoleto } from "./descartarAcervoObsoleto";
import { CHAVE_CENARIO } from "./estadoCenario";

it("descarta apenas escala10k, preservando o acervo atual, o inativo e dados reais", () => {
  const antigas = ["mock_demonstracao_escala10k_v1", "mock_demonstracao_escala10k_v2"];
  const preservadas = ["mock_demonstracao_v1", CHAVE_CENARIO, "auth-storage", "outro-projeto"];
  const dados = new Map([...antigas, ...preservadas].map(chave => [chave, `conteúdo de ${chave}`]));
  const armazenamento = { removeItem: (chave: string) => { dados.delete(chave); } };
  descartarAcervoObsoleto(armazenamento);
  descartarAcervoObsoleto(armazenamento);
  expect([...dados.keys()]).toEqual(preservadas);
  expect([...dados.values()]).toEqual(preservadas.map(chave => `conteúdo de ${chave}`));
});

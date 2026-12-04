import { describe, expect, it } from "vitest";
import {
  CLASSE_BOTAO_ALOCACAO, CLASSE_BOTAO_EQUIPE, ehLinhaProjeto,
  obterSeletorBotaoAlocacao, obterSeletorBotaoEquipe,
} from "./gantt";

describe("Contratos de linhas e seletores do Gantt", () => {
  it("ehLinhaProjeto e seletores lidam com entradas nulas, equipes e alocações", () => {
    expect(ehLinhaProjeto(null)).toBe(false);
    expect(ehLinhaProjeto(undefined)).toBe(false);
    expect(ehLinhaProjeto({ id: "equipe-3", type: "task" })).toBe(true);
    expect(ehLinhaProjeto({ id: 602, type: "project" })).toBe(true);
    expect(ehLinhaProjeto({ id: 602, type: "task" })).toBe(false);

    expect(obterSeletorBotaoAlocacao(602)).toBe(
      `button.${CLASSE_BOTAO_ALOCACAO}[data-task-id="602"]`
    );
    expect(obterSeletorBotaoAlocacao()).toBe(`button.${CLASSE_BOTAO_ALOCACAO}[data-task-id]`);
    expect(obterSeletorBotaoEquipe("equipe-2")).toBe(
      `button.${CLASSE_BOTAO_EQUIPE}[data-task-id="equipe-2"]`
    );
  });
});

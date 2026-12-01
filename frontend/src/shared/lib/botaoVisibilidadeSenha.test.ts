import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BotaoVisibilidadeSenha,
  type BotaoVisibilidadeSenhaProps,
} from "../components/ui/BotaoVisibilidadeSenha";
import { Input } from "../components/ui/Input";

function renderizarBotao(props: Partial<BotaoVisibilidadeSenhaProps> = {}) {
  return renderToStaticMarkup(
    createElement(BotaoVisibilidadeSenha, {
      visivel: false,
      onAlternar: () => {},
      ...props,
    }),
  );
}

describe("BotaoVisibilidadeSenha e Input.acaoDireita (RN-109-01 / RN-109-02 / RN-109-04)", () => {
  it("renderiza button sem aria-pressed, com rótulo padrão dinâmico, ícone aria-hidden", () => {
    const htmlOculto = renderizarBotao({ visivel: false });
    expect(htmlOculto).toMatch(/^<button[^>]*type="button"/);
    expect(htmlOculto).toContain('aria-label="Mostrar senha"');
    expect(htmlOculto).not.toContain("aria-pressed");
    expect(htmlOculto).not.toMatch(/<button[^>]*\sdisabled(?:=""|\s|>)/);
    expect(htmlOculto).toMatch(/<svg[^>]*aria-hidden="true"/);

    const htmlVisivel = renderizarBotao({ visivel: true });
    expect(htmlVisivel).toContain('aria-label="Ocultar senha"');
    expect(htmlVisivel).not.toContain("aria-pressed");
    expect(htmlVisivel).not.toMatch(/<button[^>]*\sdisabled(?:=""|\s|>)/);
    expect(htmlVisivel).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("respeita rótulos customizados, disabled e substituição de className conflitante", () => {
    const htmlCustom = renderizarBotao({
      visivel: true,
      disabled: true,
      rotuloMostrar: "Mostrar senha atual",
      rotuloOcultar: "Ocultar senha atual",
    });
    expect(htmlCustom).toContain('aria-label="Ocultar senha atual"');
    expect(htmlCustom).toMatch(/<button[^>]*\sdisabled(?:=""|\s|>)/);

    const htmlOverride = renderizarBotao({
      className: "top-2 translate-y-0",
    });
    const classe = htmlOverride.match(/class="([^"]+)"/)?.[1] ?? "";
    expect(classe).toContain("top-2");
    expect(classe).toContain("translate-y-0");
    expect(classe).not.toContain("top-1/2");
    expect(classe).not.toContain("-translate-y-1/2");
  });

  it("renderiza o campo e sua ação opcional sem vazar a prop para o HTML", () => {
    const htmlSemAcao = renderToStaticMarkup(
      createElement(Input, { id: "campo-comum", label: "E-mail", type: "email" }),
    );
    expect(htmlSemAcao).not.toContain("<button");
    expect(htmlSemAcao).not.toContain("acaoDireita");

    const htmlComAcao = renderToStaticMarkup(
      createElement(Input, {
        id: "usuario-senha",
        label: "Senha inicial",
        type: "password",
        className: "py-3 pr-14",
        acaoDireita: createElement(BotaoVisibilidadeSenha, {
          visivel: false,
          onAlternar: () => {},
        }),
      }),
    );

    expect(htmlComAcao).toContain('<input id="usuario-senha"');
    expect(htmlComAcao).toContain('aria-label="Mostrar senha"');
    expect(htmlComAcao).not.toContain("acaoDireita");
  });
});

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

[ApiController]
[Route("api/materiais")]
public class MateriaisController(BancoDados banco, ObrasNotificador notificador) : ControllerBase
{
    // tipo e custoUnitario, que o front ainda manda, são ignorados: vêm do produto (Q13).
    public record AtualizarMaterialEntrada(string? StatusLogistico, int? QuantidadeUtilizada, int? Quantidade,
        int? ProdutoId);

    /// <summary>Atualiza o material: status logístico e quantidade utilizada (Administrador e Financeiro) ou
    /// quantidade pedida (Administrador e Engenharia) (rota 20, RF-06).</summary>
    /// <remarks>Status na ordem EmSolicitacao → Comprado → EmTransito → Disponivel → Utilizado; só o próximo é aceito (Q12).
    /// A quantidade só muda em EmSolicitacao. Campo igual ao valor atual é ignorado. O produto não pode ser trocado.</remarks>
    [Authorize(Roles = Perfis.Leitura)]
    [HttpPatch("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Atualizar(int id, AtualizarMaterialEntrada e)
    {
        if (e.StatusLogistico is null && e.QuantidadeUtilizada is null && e.Quantidade is null)
            return Erro.Criar(400, "VALIDATION_ERROR", "Informe statusLogistico, quantidadeUtilizada e/ou quantidade.");
        if (e.StatusLogistico is not null && !RegrasBase.StatusLogistico.Contains(e.StatusLogistico))
            return Erro.Criar(400, "INVALID_STATUS_LOGISTICO",
                $"statusLogistico '{e.StatusLogistico}' inválido. Valores aceitos: {string.Join(", ", RegrasBase.StatusLogistico)}.");
        if (e.QuantidadeUtilizada < 0)
            return Erro.Criar(400, "VALIDATION_ERROR", "quantidadeUtilizada não pode ser negativa.");
        if (e.Quantidade <= 0)
            return Erro.Criar(400, "VALIDATION_ERROR", "quantidade deve ser maior que zero.");
        try
        {
            var material = banco.AtualizarMaterial(id, e.StatusLogistico, e.QuantidadeUtilizada, e.Quantidade,
                e.ProdutoId, User.Perfil() ?? "", this.UsuarioAtualId());
            await notificador.MaterialAtualizadoAsync();
            return Ok(material.Saida(veValores: !User.IsInRole(Perfis.Engenharia)));
        }
        catch (RegraVioladaException ex) when (ex.Status == 403)
        {
            return this.AcessoNegado(ex.Message, "AlteracaoMaterialForaDoPerfil");
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }

    /// <summary>Exclui um material da obra antes da compra (rota 20d, RF-06).</summary>
    /// <remarks>Só material em EmSolicitacao; depois disso responde 409 MATERIAL_JA_COMPRADO. Grava audit_log.</remarks>
    [Authorize(Roles = Perfis.Gestao)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Excluir(int id)
    {
        try
        {
            banco.ExcluirMaterial(id, this.UsuarioAtualId());
            await notificador.MaterialAtualizadoAsync();
            return NoContent();
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }
}

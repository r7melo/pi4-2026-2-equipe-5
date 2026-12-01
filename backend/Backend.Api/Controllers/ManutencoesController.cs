using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Manutenção feita pelo instalador de campo (RF-05). Só manutenções de obras cuja equipe o usuário do token integra
// ou integrou (equipe temporal); a equipe fixa da manutenção continua valendo para os dados de antes da Sprint 5.
[ApiController]
[Route("api/manutencoes")]
[Authorize(Roles = Perfis.Instalador)]
public class ManutencoesController(BancoDados banco) : ControllerBase
{
    public record ConcluirEntrada(string? ServicoExecutado);
    public record ComentarioEntrada(string? Descricao);

    /// <summary>Conclui a manutenção com o serviço executado (rota 40).</summary>
    /// <remarks>Grava historico_obra (ManutencaoConcluida) e audit_log. Manutenção de outra equipe responde 403.</remarks>
    [HttpPatch("{id:int}/concluir")]
    [ProducesResponseType(typeof(ManutencaoConcluidaBanco), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Concluir(int id, ConcluirEntrada e) =>
        Executar(usuario => Ok(banco.ConcluirManutencao(id, e.ServicoExecutado, usuario)));

    /// <summary>Comenta a manutenção; o comentário é gravado com tipo Manutencao (rota 41).</summary>
    [HttpPost("{id:int}/comentarios")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Comentar(int id, ComentarioEntrada e) => Executar(usuario =>
    {
        var comentario = banco.CriarComentarioManutencao(id, e.Descricao, usuario);
        return Created($"/api/manutencoes/{id}/comentarios", comentario);
    });

    IActionResult Executar(Func<int, IActionResult> acao)
    {
        try
        {
            // Manutenção existente fora das equipes do usuário responde 403; inexistente continua 404.
            return acao(this.UsuarioAtualId());
        }
        catch (RegraVioladaException ex) when (ex.Status == 403)
        {
            return this.AcessoNegado("Esta manutenção não é de uma equipe sua.", "ManutencaoDeOutraEquipe");
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }
}

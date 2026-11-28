using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Cadastro de clientes (RF-23). O formulário de obra só escolhe um cliente já cadastrado.
[ApiController]
[Route("api/clientes")]
[Authorize(Roles = Perfis.Gestao)]
public class ClientesController(BancoDados banco) : ControllerBase
{
    public record ClienteEntrada(string? Nome, string? CpfCnpj, string? Cidade, string? Endereco,
        string? Telefone, string? Email, string? DadosContrato);

    /// <summary>Lista os clientes com a quantidade de obras vinculadas (rota 10).</summary>
    /// <param name="nome">Parte do nome.</param>
    /// <param name="page">Página, a partir de 1.</param>
    /// <param name="pageSize">Itens por página.</param>
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    public IActionResult Listar(string? nome, int page = 1, int pageSize = 20) =>
        Executar(() => Ok(banco.ListarClientes(nome, page, pageSize)));

    /// <summary>Cadastra cliente (rota 11). Nome e CPF/CNPJ válido e único são obrigatórios.</summary>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public IActionResult Criar(ClienteEntrada e) => Executar(() =>
    {
        var cliente = banco.CriarCliente(Banco(e));
        return Created($"/api/clientes/{cliente.Id}", cliente);
    });

    /// <summary>Edita cliente (rota 10a). Campo omitido mantém o valor atual.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public IActionResult Editar(int id, ClienteEntrada e) => Executar(() =>
        banco.EditarCliente(id, Banco(e)) is { } cliente ? Ok(cliente) : NaoEncontrado(id));

    /// <summary>Exclui cliente sem obras vinculadas, inclusive excluídas (rota 10b).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public IActionResult Excluir(int id) => Executar(() =>
        banco.ExcluirCliente(id, this.UsuarioAtualId()) ? NoContent() : NaoEncontrado(id));

    static ClienteNovoBanco Banco(ClienteEntrada e) =>
        new(e.Nome!, e.CpfCnpj!, e.Cidade, e.Endereco, e.Telefone, e.Email, e.DadosContrato);

    static ObjectResult NaoEncontrado(int id) => Erro.Criar(404, "CLIENTE_NOT_FOUND", $"Cliente {id} não encontrado.");

    static IActionResult Executar(Func<IActionResult> acao)
    {
        try { return acao(); }
        catch (RegraVioladaException ex) { return Erro.Criar(ex.Status, ex.Code, ex.Message); }
    }
}

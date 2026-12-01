using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

[ApiController]
[Route("api/obras")]
public class ObrasController(BancoDados banco, ObrasNotificador notificador) : ControllerBase
{
    static readonly string[] Categorias = ["Residencial", "Comercial"];

    public record PagamentoEntrada(int? PrazoContratualDias, DateOnly? DataConfirmacao);
    public record ClienteEntrada(string? Nome, string? CpfCnpj, string? Cidade, string? Endereco,
        string? Telefone, string? Email, string? DadosContrato);
    // clienteNome, cidade e cpfCnpj soltos são o formato anterior, aceito enquanto o front não usa "cliente".
    public record CriarObraEntrada(int? ClienteId, ClienteEntrada? Cliente, string? ClienteNome, string? Cidade,
        string? CpfCnpj, string? Categoria, int? QuantidadePaineis, int? QuantidadeInversores, string? Endereco,
        string? Descricao, DateOnly? DataInicioEstimada, DateOnly? DataFimEstimada, PagamentoEntrada? Pagamento,
        int? PrazoContratualDias);
    public record EditarObraEntrada(string? Cidade, string? Categoria, int? QuantidadePaineis,
        int? QuantidadeInversores, string? Endereco, string? Descricao, DateOnly? DataInicioEstimada,
        DateOnly? DataFimEstimada, PagamentoEntrada? Pagamento);
    public record MoverStatusEntrada(string? StatusNovo, string? Observacao);
    public record MaterialEntrada(int? ProdutoId, int? Quantidade);

    /// <summary>Cadastra obra (rota 13, RF-03).</summary>
    /// <remarks>Formato do contrato: clienteId e prazoContratualDias. Ainda aceita o formato anterior do front
    /// (pagamento.prazoContratualDias, pagamento.dataConfirmacao e cliente novo em cliente).</remarks>
    [Authorize(Roles = Perfis.Gestao)]
    [HttpPost]
    public async Task<IActionResult> Criar(CriarObraEntrada e)
    {
        if (e.QuantidadePaineis is null or <= 0)
            return Validacao("quantidadePaineis é obrigatório e deve ser maior que zero.");
        if (e.QuantidadeInversores < 0)
            return Validacao("quantidadeInversores não pode ser negativo.");
        // Contrato: prazoContratualDias solto. pagamento { prazoContratualDias, dataConfirmacao } é o formato que o front usa.
        if ((e.PrazoContratualDias ?? e.Pagamento?.PrazoContratualDias) is not int prazo || prazo <= 0)
            return Validacao("prazoContratualDias é obrigatório e deve ser maior que zero.");
        // Sem a data, o BancoDados grava nulo (ou o dia do cadastro, enquanto a coluna for NOT NULL).
        var dataConfirmacao = e.Pagamento?.DataConfirmacao;
        if (e.DataFimEstimada < e.DataInicioEstimada)
            return Validacao("dataFimEstimada não pode ser anterior a dataInicioEstimada.");
        if (e.Categoria is not null && !Categorias.Contains(e.Categoria))
            return CategoriaInvalida(e.Categoria);
        if (string.IsNullOrWhiteSpace(e.Endereco) || e.Endereco.Trim().Length > 255)
            return Validacao("endereco é obrigatório e deve ter no máximo 255 caracteres.");

        var cliente = e.Cliente ?? (e.ClienteNome is null && e.CpfCnpj is null ? null
            : new ClienteEntrada(e.ClienteNome, e.CpfCnpj, e.Cidade, null, null, null, null));
        if (e.ClienteId is not null && cliente is not null)
            return Validacao("Informe clienteId (cliente existente) ou cliente (cliente novo), não os dois.");
        if (e.ClienteId is null && cliente is null)
            return Validacao("Informe o clienteId de um cliente existente ou os dados do cliente novo em cliente.");
        ClienteNovoBanco? clienteNovo = null;
        if (cliente is not null)
        {
            var erro = ValidarCliente(cliente, out clienteNovo);
            if (erro is not null) return erro;
        }

        try
        {
            var obra = banco.CriarObra(e.ClienteId, clienteNovo, e.Categoria, e.QuantidadePaineis.Value,
                e.QuantidadeInversores, e.Endereco.Trim(), Limpar(e.Descricao), e.DataInicioEstimada,
                e.DataFimEstimada, dataConfirmacao, prazo, this.UsuarioAtualId());
            await notificador.ObraAtualizadaAsync();
            return Created($"/api/obras/{obra.Id}", obra);
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }

    // Rota 6 — UC-02, RF-04
    [Authorize(Roles = Perfis.Leitura)]
    [HttpGet]
    public IActionResult Listar(string? status, string? clienteNome, string? categoria, int page = 1, int pageSize = 20)
    {
        if (status is not null && !RegrasBase.StatusObra.Contains(status))
            return StatusInvalido(status);
        if (page < 1 || pageSize < 1)
            return Erro.Criar(400, "INVALID_PARAMETER", "page e pageSize devem ser maiores ou iguais a 1.");
        return Ok(banco.ListarObras(status, clienteNome, categoria, page, pageSize));
    }

    // Rota 8 — UC-01, RN-04
    [Authorize(Roles = Perfis.Todos)]
    [HttpGet("{id:int}")]
    public IActionResult Detalhar(int id)
    {
        var obra = banco.BuscarObra(id);
        if (obra is null) return ObraNaoEncontrada(id);
        return this.PodeVerObra(banco, id) ? Ok(Detalhe(obra, User.VeValores())) : this.ObraDeOutraEquipe(id);
    }

    // Rota 9 — UC-01, RF-03
    [Authorize(Roles = Perfis.Gestao)]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Editar(int id, EditarObraEntrada e)
    {
        var atual = banco.BuscarObra(id);
        if (atual is null) return ObraNaoEncontrada(id);
        var inicio = e.DataInicioEstimada ?? atual.DataInicioEstimada;
        var fim = e.DataFimEstimada ?? atual.DataFimEstimada;
        if (fim < inicio)
            return Validacao("dataFimEstimada não pode ser anterior a dataInicioEstimada.");
        if (e.QuantidadePaineis <= 0)
            return Validacao("quantidadePaineis deve ser maior que zero.");
        if (e.QuantidadeInversores < 0)
            return Validacao("quantidadeInversores não pode ser negativo.");
        if (e.Pagamento?.PrazoContratualDias <= 0)
            return Validacao("pagamento.prazoContratualDias deve ser maior que zero.");
        if (e.Categoria is not null && !Categorias.Contains(e.Categoria))
            return CategoriaInvalida(e.Categoria);
        if (e.Endereco is not null && (string.IsNullOrWhiteSpace(e.Endereco) || e.Endereco.Trim().Length > 255))
            return Validacao("endereco não pode ser vazio e deve ter no máximo 255 caracteres.");
        if (e.Cidade?.Trim().Length > 100)
            return Validacao("cidade deve ter no máximo 100 caracteres.");

        var obra = banco.EditarObra(id, e.Cidade, e.Categoria, e.QuantidadePaineis, e.QuantidadeInversores,
            e.Endereco?.Trim(), Limpar(e.Descricao), e.DataInicioEstimada, e.DataFimEstimada,
            // Rota 15 não recebe campos de valor (RF-26): a data de confirmação só muda no cadastro.
            e.Pagamento?.PrazoContratualDias, null);
        if (obra is null) return ObraNaoEncontrada(id);
        await notificador.ObraAtualizadaAsync();
        return Ok(Detalhe(obra, User.VeValores()));
    }

    /// <summary>Exclusão lógica da obra (rota 16, RF-03).</summary>
    /// <remarks>Sai das listagens, do Kanban e do Gantt (programações futuras removidas); histórico,
    /// comentários e custos ficam. Obra EmAndamento não pode ser excluída.</remarks>
    [Authorize(Roles = Perfis.Gestao)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Excluir(int id)
    {
        try
        {
            if (!banco.ExcluirObra(id, this.UsuarioAtualId())) return ObraNaoEncontrada(id);
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
        await notificador.ObraAtualizadaAsync();
        await notificador.ProgramacaoAtualizadaAsync();
        return NoContent();
    }

    // Rota 11 — UC-02, RF-04, RF-06, RF-10, RF-13
    [Authorize(Roles = Perfis.Gestao)]
    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> MoverStatus(int id, MoverStatusEntrada e, [FromServices] Email email)
    {
        if (string.IsNullOrWhiteSpace(e.StatusNovo))
            return Erro.Criar(400, "MISSING_STATUS", "Novo status não informado (campo statusNovo).");
        if (!RegrasBase.StatusObra.Contains(e.StatusNovo))
            return StatusInvalido(e.StatusNovo);

        var movimento = banco.MoverStatus(id, e.StatusNovo, e.Observacao, this.UsuarioAtualId());
        if (movimento is null) return ObraNaoEncontrada(id);
        if (!movimento.Alterado)
            return Erro.Criar(400, "INVALID_STATUS_TRANSITION",
                $"Não é possível mover a obra de {movimento.StatusAnterior} para {e.StatusNovo}. " +
                $"Próxima(s) etapa(s) permitida(s): {string.Join(", ", movimento.Permitidos)}.");
        await notificador.ObraAtualizadaAsync();
        var emailEnviado = movimento.StatusNovo == "Concluido" && NotificarConclusao(id, email);
        return Ok(new
        {
            movimento.Id, movimento.StatusAnterior, movimento.StatusNovo,
            movimento.DataAlteracao, EmailNotificacaoEnviado = emailEnviado,
        });
    }

    // RF-13: e-mail de conclusão para o cliente, fora da transação; falha no envio só vai para o log e não
    // desfaz a mudança de status. "Enviado" = entregue ao SMTP configurado, para um cliente com e-mail.
    bool NotificarConclusao(int obraId, Email email)
    {
        var contato = banco.BuscarContatoConclusao(obraId);
        if (string.IsNullOrWhiteSpace(contato?.ClienteEmail)) return false;
        email.EnviarEmSegundoPlano(contato.ClienteEmail, $"Obra {obraId} concluída - ZL Engenharia Solar",
            $"Olá, {contato.ClienteNome}.\n\nA instalação do seu sistema de energia solar em {contato.Endereco} " +
            $"foi concluída (obra {obraId}).\n\nEm caso de dúvida, responda este e-mail ou fale com a ZL Engenharia Solar.");
        return email.Configurado;
    }

    // Rota 12 — RF-06, RN-04
    [Authorize(Roles = Perfis.Todos)]
    [HttpGet("{id:int}/materiais")]
    public IActionResult ListarMateriais(int id)
    {
        if (banco.BuscarObra(id) is null) return ObraNaoEncontrada(id);
        if (!this.PodeVerObra(banco, id)) return this.ObraDeOutraEquipe(id);
        var veValores = User.VeValores();
        return Ok(banco.ListarMateriais(id).Select(m => m.Saida(veValores)));
    }

    /// <summary>Inclui material na obra a partir de um produto ativo do catálogo (rota 19, RF-06 e RF-25).</summary>
    /// <remarks>O material nasce em EmSolicitacao e guarda o preço do produto no momento da inclusão (Q13).</remarks>
    [Authorize(Roles = Perfis.Gestao)]
    [HttpPost("{id:int}/materiais")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RegistrarMaterial(int id, MaterialEntrada e)
    {
        if (e.ProdutoId is null)
            return Validacao("produtoId é obrigatório.");
        if (e.Quantidade is null or <= 0)
            return Validacao("quantidade é obrigatória e deve ser maior que zero.");
        if (banco.BuscarObra(id) is null) return ObraNaoEncontrada(id);
        try
        {
            var material = banco.CriarMaterial(id, e.ProdutoId.Value, e.Quantidade.Value);
            await notificador.MaterialAtualizadoAsync();
            return Created($"/api/obras/{id}/materiais", material.Saida(User.VeValores()));
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }

    // Rota 15 — RF-11
    [Authorize(Roles = Perfis.Leitura)]
    [HttpGet("{id:int}/historico")]
    public IActionResult ListarHistorico(int id)
    {
        if (banco.BuscarObra(id) is null) return ObraNaoEncontrada(id);
        return Ok(banco.ListarHistorico(id));
    }

    // RF-26: para Engenharia e Instalador os campos de valor não vêm nem como null.
    static object Detalhe(ObraBanco obra, bool veValores)
    {
        var dados = new Dictionary<string, object?>
        {
            ["id"] = obra.Id, ["status"] = obra.Status, ["categoria"] = obra.Categoria,
            ["quantidadePaineis"] = obra.QuantidadePaineis, ["quantidadeInversores"] = obra.QuantidadeInversores,
            ["endereco"] = obra.Endereco, ["descricao"] = obra.Descricao,
            ["dataInicioEstimada"] = obra.DataInicioEstimada, ["dataFimEstimada"] = obra.DataFimEstimada,
            ["dataInicioReal"] = obra.DataInicioReal, ["dataFimReal"] = obra.DataFimReal,
            ["cliente"] = obra.Cliente,
        };
        if (veValores)
        {
            dados["pagamento"] = new { obra.Pagamento.PrazoContratualDias, obra.Pagamento.DataConfirmacao };
            dados["valorObra"] = obra.ValorObra;
        }
        else
            dados["pagamento"] = new { obra.Pagamento.PrazoContratualDias };
        return dados;
    }

    // CPF/CNPJ é guardado só com dígitos (o contrato aceita a máscara na entrada).
    static ObjectResult? ValidarCliente(ClienteEntrada c, out ClienteNovoBanco? cliente)
    {
        cliente = null;
        var cpfCnpj = c.CpfCnpj is null ? "" : Regex.Replace(c.CpfCnpj, "[.\\-/ ]", "");
        if (string.IsNullOrWhiteSpace(c.Nome) || c.Nome.Trim().Length > 200)
            return Validacao("cliente.nome é obrigatório e deve ter no máximo 200 caracteres.");
        if (!Regex.IsMatch(cpfCnpj, "^[0-9]{11}([0-9]{3})?$"))
            return Validacao("cliente.cpfCnpj é obrigatório e deve ter 11 (CPF) ou 14 (CNPJ) dígitos.");
        if (!Validacoes.CpfCnpjValido(cpfCnpj))
            return Validacao("cliente.cpfCnpj inválido: os dígitos verificadores não conferem.");
        if (c.Cidade?.Trim().Length > 100)
            return Validacao("cliente.cidade deve ter no máximo 100 caracteres.");
        if (c.Endereco?.Trim().Length > 255)
            return Validacao("cliente.endereco deve ter no máximo 255 caracteres.");
        if (c.Telefone?.Trim().Length > 30)
            return Validacao("cliente.telefone deve ter no máximo 30 caracteres.");
        if (c.Email?.Trim().Length > 200)
            return Validacao("cliente.email deve ter no máximo 200 caracteres.");
        if (!string.IsNullOrWhiteSpace(c.Email) && !Validacoes.EmailValido(c.Email.Trim()))
            return Validacao("cliente.email não está num formato válido (ex.: contato@empresa.com.br).");
        cliente = new ClienteNovoBanco(c.Nome.Trim(), cpfCnpj, Limpar(c.Cidade), Limpar(c.Endereco),
            Limpar(c.Telefone), Limpar(c.Email), Limpar(c.DadosContrato));
        return null;
    }

    static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    static ObjectResult ObraNaoEncontrada(int id) => Erro.Criar(404, "OBRA_NOT_FOUND", $"Obra {id} não encontrada.");
    static ObjectResult Validacao(string mensagem) => Erro.Criar(400, "VALIDATION_ERROR", mensagem);
    static ObjectResult CategoriaInvalida(string categoria) =>
        Validacao($"categoria '{categoria}' inválida. Valores aceitos: {string.Join(", ", Categorias)}.");
    static ObjectResult StatusInvalido(string status) => Erro.Criar(400, "INVALID_STATUS",
        $"Status '{status}' inválido. Valores aceitos: {string.Join(", ", RegrasBase.StatusObra)}.");
}

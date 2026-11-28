namespace Backend.Api;

public sealed partial class BancoDados
{
    // Rota 16 (RF-03): exclusão lógica. false quando a obra não existe ou já foi excluída.
    // Histórico, comentários e custos ficam; as programações futuras saem com suas equipes.
    public bool ExcluirObra(int obraId, int usuarioId)
    {
        using var conexao = Abrir();
        using var transacao = conexao.BeginTransaction();
        string status;
        using (var buscar = Comando(conexao, transacao,
            "SELECT status::text FROM obra WHERE id = @id AND excluida_em IS NULL FOR UPDATE", ("id", obraId)))
        {
            if (buscar.ExecuteScalar() is not string atual) return false;
            status = atual;
        }
        if (status == "EmAndamento")
            throw new RegraVioladaException(400, "VALIDATION_ERROR",
                $"A obra {obraId} está em execução (EmAndamento) e não pode ser excluída.");
        // equipe_temporal leva os integrantes em cascata; a FK de reserva dos integrantes não deixa apagar a
        // programação antes deles.
        const string Futuras = "SELECT id FROM programacao_obra WHERE id_obra = @id AND data_inicio > CURRENT_DATE";
        using (var equipes = Comando(conexao, transacao,
            $"DELETE FROM equipe_temporal WHERE id_programacao IN ({Futuras})", ("id", obraId)))
            equipes.ExecuteNonQuery();
        int removidas;
        using (var programacoes = Comando(conexao, transacao,
            "DELETE FROM programacao_obra WHERE id_obra = @id AND data_inicio > CURRENT_DATE", ("id", obraId)))
            removidas = programacoes.ExecuteNonQuery();
        using (var excluir = Comando(conexao, transacao,
            "UPDATE obra SET excluida_em = timezone('UTC', now()) WHERE id = @id", ("id", obraId)))
            excluir.ExecuteNonQuery();
        Auditar(conexao, transacao, usuarioId, "ExcluirObra", "obra", obraId,
            new { status, programacoesFuturasRemovidas = removidas });
        transacao.Commit();
        return true;
    }
}

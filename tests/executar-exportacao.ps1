param([switch]$PularBuild, [switch]$ManterAmbiente, [switch]$SemBenchmark, [string]$DiretorioSaida)
$ErrorActionPreference = 'Stop'
$repoExportacao = Split-Path -Parent $PSScriptRoot
$idExportacao = 'pi4-exportacao138-' + [Guid]::NewGuid().ToString('N').Substring(0, 10)
$bancoExportacao = "$idExportacao-db"
$apiExportacao = "$idExportacao-api"
$senhaExportacao = [Guid]::NewGuid().ToString('N')
$jwtExportacao = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$imagemExportacao = 'pi4-exportacao138:qa'
$saidaExportacao = if ($DiretorioSaida) { [IO.Path]::GetFullPath($DiretorioSaida) } else { Join-Path ([IO.Path]::GetTempPath()) $idExportacao }
$criadosExportacao = [System.Collections.Generic.List[string]]::new()
$redeCriadaExportacao = $false
$sucessoExportacao = $false
New-Item -ItemType Directory -Force -Path $saidaExportacao | Out-Null
function Docker-Exportacao([string[]]$Argumentos) {
    & docker @Argumentos
    if ($LASTEXITCODE -ne 0) { throw "Docker falhou (código $LASTEXITCODE)." }
}
try {
    if (-not $PularBuild) { Docker-Exportacao @('build','--tag',$imagemExportacao,'--file','backend/Dockerfile',$repoExportacao) }
    Docker-Exportacao @('network','create',$idExportacao)
    $redeCriadaExportacao = $true
    Docker-Exportacao @('run','--detach','--name',$bancoExportacao,'--network',$idExportacao,
        '--env',"POSTGRES_PASSWORD=$senhaExportacao",'--mount',"type=bind,source=$repoExportacao,target=/source,readonly",'postgres:16-alpine')
    $criadosExportacao.Add($bancoExportacao)
    $prontoExportacao = $false
    for ($tExportacao=0; $tExportacao -lt 30; $tExportacao++) {
        & docker exec $bancoExportacao pg_isready -U postgres *> $null
        if ($LASTEXITCODE -eq 0) { $prontoExportacao=$true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $prontoExportacao) { throw 'Banco de testes não iniciou.' }
    Docker-Exportacao @('exec',$bancoExportacao,'createdb','-U','postgres','exportacao138')
    Docker-Exportacao @('exec',$bancoExportacao,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','exportacao138',
        '-f','/source/database/01_schema.sql','-f','/source/database/02_seed.sql')
    $conexaoExportacao="Host=$bancoExportacao;Username=postgres;Password=$senhaExportacao;Database=exportacao138"
    Docker-Exportacao @('run','--detach','--name',$apiExportacao,'--network',$idExportacao,
        '--publish','127.0.0.1::8000','--env',"ConnectionStrings__DefaultConnection=$conexaoExportacao",'--env',"JWT_SECRET=$jwtExportacao",
        '--env','Cors__AllowedOrigins__0=http://127.0.0.1:5139','--env','Cors__AllowedOrigins__1=http://localhost:5139','--env','ASPNETCORE_ENVIRONMENT=Production',$imagemExportacao)
    $criadosExportacao.Add($apiExportacao)
    $portaExportacao=(& docker port $apiExportacao '8000/tcp').Trim().Split(':')[-1]
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível obter a porta de testes.' }
    $urlHostExportacao="http://127.0.0.1:$portaExportacao"
    $prontoExportacao=$false
    for ($tExportacao=0; $tExportacao -lt 45; $tExportacao++) {
        try { Invoke-WebRequest "$urlHostExportacao/api/auth/me" -UseBasicParsing | Out-Null }
        catch { if ([int]$_.Exception.Response.StatusCode -eq 401) { $prontoExportacao=$true;break } }
        Start-Sleep -Seconds 1
    }
    if (-not $prontoExportacao) { & docker logs $apiExportacao --tail 30; throw 'API de testes não iniciou.' }
    $comandoExportacao=@'
set -e
mkdir -p /tmp/work
cp -r /source/backend /source/database /source/tests /tmp/work/
cd /tmp/work
dotnet run --configuration Release --project tests/exportacao/Backend.Exportacao.Tests.csproj -- --limites
dotnet run --configuration Release --project tests/exportacao/Backend.Exportacao.Tests.csproj
'@
    if ($SemBenchmark) { $comandoExportacao = $comandoExportacao.TrimEnd() + ' -- --sem-benchmark' }
    Docker-Exportacao @('run','--rm','--network',$idExportacao,'--env',"EXPORTACAO_TEST_CONNECTION=$conexaoExportacao",
        '--env',"EXPORTACAO_TEST_URL=http://${apiExportacao}:8000",'--env','EXPORTACAO_TEST_OUTPUT=/output',
        '--mount',"type=bind,source=$repoExportacao,target=/source,readonly",'--mount',"type=bind,source=$saidaExportacao,target=/output",
        'mcr.microsoft.com/dotnet/sdk:8.0-bookworm-slim','sh','-c',$comandoExportacao.Replace("`r",''))
    @{ rede=$idExportacao; banco=$bancoExportacao; api=$apiExportacao; url=$urlHostExportacao; imagem=$imagemExportacao } |
        ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $saidaExportacao 'ambiente.json')
    $sucessoExportacao=$true
}
finally {
    if (-not ($ManterAmbiente -and $sucessoExportacao)) {
        $errosLimpezaExportacao=@()
        foreach($nomeExportacao in $criadosExportacao) {
            & docker rm --force --volumes $nomeExportacao | Out-Null
            if ($LASTEXITCODE -ne 0) { $errosLimpezaExportacao += $nomeExportacao }
        }
        if ($redeCriadaExportacao) {
            & docker network rm $idExportacao | Out-Null
            if ($LASTEXITCODE -ne 0) { $errosLimpezaExportacao += $idExportacao }
        }
        if ($errosLimpezaExportacao.Count) { throw "Falha ao remover recursos próprios: $($errosLimpezaExportacao -join ', ')." }
    }
}
if ($ManterAmbiente) { Write-Output "PASSOU. Ambiente exclusivo preservado para navegador: $urlHostExportacao" }
else { Write-Output 'PASSOU. Ambiente descartável removido.' }

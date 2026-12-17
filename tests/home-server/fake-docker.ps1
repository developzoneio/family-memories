# Stands in for Docker where Linux containers cannot run, as in CI on Windows. It understands only what the scripts and
# the runbook use. The database is a real PostgreSQL in FM_TEST_PGBIN; /tmp of the container is the folder FM_TEST_TMP.
function docker {
    $words = New-Object Collections.Generic.Queue[string]
    foreach ($word in $args) { $words.Enqueue([string]$word) }
    if ($words.Dequeue() -ne 'compose') { throw 'Only docker compose is faked.' }
    while ($words.Peek() -in '--file', '-f', '--progress') { $null = $words.Dequeue(); $null = $words.Dequeue() }

    $verb = $words.Dequeue()
    $global:LASTEXITCODE = 0
    if ($verb -in 'pull', 'up', 'run', 'down') { return }
    if ($verb -eq 'config') {
        Write-FakeConfig $words.ToArray()
        return
    }
    if ($verb -eq 'cp') {
        $from, $to = $words.ToArray() -replace '^db:/tmp/', "$env:FM_TEST_TMP\"
        Copy-Item -LiteralPath $from -Destination $to
        return
    }
    if ($verb -ne 'exec') { throw "docker compose $verb is not faked." }

    while ($words.Peek() -in '-T', '-u') { if ($words.Dequeue() -eq '-u') { $null = $words.Dequeue() } }
    if ($words.Dequeue() -ne 'db') { throw 'Only the service db is faked.' }
    $program = $words.Dequeue()
    $arguments = @($words.ToArray() -replace '^/tmp/', "$env:FM_TEST_TMP\")
    if ($program -eq 'sha256sum') {
        return "$((Get-FileHash -LiteralPath $arguments[0]).Hash.ToLower())  $($arguments[0])"
    }
    if ($program -eq 'rm') {
        $arguments | Where-Object { $_ -ne '-f' } | ForEach-Object { [IO.File]::Delete($_) }
        return
    }
    & "$env:FM_TEST_PGBIN\$program.exe" @arguments
    $global:LASTEXITCODE = $LASTEXITCODE
}

# The photo folder, as Docker Compose reads it from the .env file
function Write-FakeConfig([string[]]$Options) {
    $settings = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '.env'))
    $folder = [regex]::Match($settings, "(?m)^FM_PHOTO_FOLDER='(.*)'").Groups[1].Value.Replace('/', '\')
    $mount = @{ source = $folder; target = '/data/photos' }
    $json = @{ services = @{ app = @{ volumes = @($mount) } } } | ConvertTo-Json -Depth 5
    [IO.File]::WriteAllText($Options[[Array]::IndexOf($Options, '--output') + 1], $json)
}

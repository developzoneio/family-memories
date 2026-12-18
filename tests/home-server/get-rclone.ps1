# Downloads the rclone version of the server (SPEC-006 plan, DEC-601) once, checks it, and returns the path of the
# program
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$name = 'rclone-v1.76.1-windows-amd64'
$sha256 = 'DD427474E0CDB8BF1461C742340C893F153EC7BEDE92E5C1C80659248EC1DFA8'

$folder = Join-Path ([IO.Path]::GetTempPath()) 'fm-script-tests-rclone'
$zip = Join-Path $folder "$name.zip"
[IO.Directory]::CreateDirectory($folder) | Out-Null
if (-not (Test-Path -LiteralPath $zip)) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $address = "https://github.com/rclone/rclone/releases/download/v1.76.1/$name.zip"
    Invoke-WebRequest $address -OutFile $zip -UseBasicParsing
}
# Also when it was downloaded earlier
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha256) {
    Remove-Item -LiteralPath $zip
    throw 'The download of rclone does not have the expected checksum.'
}
Expand-Archive -LiteralPath $zip -DestinationPath $folder -Force
return Join-Path $folder "$name\rclone.exe"

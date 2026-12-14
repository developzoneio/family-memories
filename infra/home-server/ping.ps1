# Tells Healthchecks.io that the site works, as seen from the internet (SPEC-003 FR-313). Runs every 5 minutes.
param(
    # For tests only: an address to check instead of the public one
    [string]$Address
)

. (Join-Path $PSScriptRoot 'common.ps1')

if ($Address -eq '') {
    $Address = "https://$(Read-Secret 'public-domain')/api/health/ready"
}

try {
    # An error status is an exception
    $response = Invoke-RestMethod $Address -UseBasicParsing -TimeoutSec 30
}
catch {
    throw 'The site does not answer or is not healthy, so no ping was sent.'
}
if ($response.status -ne 'healthy') {
    throw 'The site gave an unexpected answer, so no ping was sent.'
}

# The task then ends with a non-zero result if Healthchecks.io was not reached
Send-Ping 'ping-site' -Required

#!/usr/bin/env bash
# The one local verification command; CI runs the same groups (Technical Design QA-03).
#
#   scripts/verify.sh                      every group
#   scripts/verify.sh backend frontend     only the named groups
#
# Groups: repository, backend, frontend, browser. It stops at the first failing stage with a non-zero exit code.
# On Windows, run it in Git Bash (ADR-002).
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

readonly ALL_GROUPS=(repository backend frontend browser)
readonly SECRET_SCANNER="ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f"

has_frontend_packages=false

# Commands run as an `if` condition, where Bash ignores `set -e`: a stage function must return its own failure.
run_stage() {
    local name="$1"
    shift

    printf '\n==> %s\n' "$name"
    if ! "$@"; then
        printf '\nFAILED: %s\n' "$name" >&2
        exit 1
    fi
}

in_frontend() {
    (cd src/frontend && "$@")
}

check_docker() {
    if ! docker info >/dev/null 2>&1; then
        echo "Docker is not running. Start Docker Desktop and try again." >&2
        return 1
    fi
}

check_node() {
    local expected actual
    expected="$(tr -d '[:space:]' <.nvmrc)"
    actual="$(node --version 2>/dev/null || echo 'not installed')"

    if [[ "$actual" != "v$expected."* ]]; then
        echo "Node $expected is required (.nvmrc), but the current version is: $actual" >&2
        return 1
    fi
}

check_postgres_tag() {
    local pattern='s/^ *image: *(postgres:[^[:space:]]+).*/\1/p'
    local dev_tag server_tag test_tag
    dev_tag="$(sed -nE "$pattern" infra/compose.dev.yml)"
    server_tag="$(sed -nE "$pattern" infra/home-server/compose.yml)"
    test_tag="$(sed -nE 's/.*TAG = "(postgres:[^"]+)".*/\1/p' \
        tests/backend/FamilyMemories.IntegrationTests/Infrastructure/DatabaseImage.cs)"

    echo "Development: ${dev_tag:-not found}; home server: ${server_tag:-not found}; tests: ${test_tag:-not found}"
    if [[ -z "$dev_tag" || "$dev_tag" != "$test_tag" || "$dev_tag" != "$server_tag" ]]; then
        echo "compose.dev.yml, home-server/compose.yml and DatabaseImage.cs must use the same PostgreSQL tag." >&2
        return 1
    fi
}

# Two damaged photos rendering together were measured at up to 2.9 GB (issue #118), so the app has 4 GB (plan section 8)
check_app_limits() {
    local app
    app="$(sed -n '/^  app:/,/^  [a-z]/p' infra/home-server/compose.yml)"
    echo "$app" | grep -E '^ *(mem_limit|cap_drop|security_opt):'
    if ! echo "$app" | grep -qE '^ *mem_limit: *4g *$' ||
        ! echo "$app" | grep -qE '^ *cap_drop: *\[ALL\] *$' ||
        ! echo "$app" | grep -qE '^ *security_opt: *\[no-new-privileges:true\] *$'; then
        echo "The app service of home-server/compose.yml needs mem_limit 4g, cap_drop [ALL] and no-new-privileges." >&2
        return 1
    fi
}

# Only the tracked files are sent to the scanner, so an untracked infra/.env never is. The archive goes through standard
# input because mounting a Windows folder into a container needs a different path in Git Bash.
scan_secrets() {
    git ls-files -z |
        tar --create --null --files-from=- --file=- |
        docker run --rm --interactive --network none --entrypoint sh "$SECRET_SCANNER" -c \
            'mkdir /tmp/files && cd /tmp/files && tar -xf - && gitleaks dir . --no-banner --redact --verbose'
}

install_frontend_packages() {
    if [[ "$has_frontend_packages" == true ]]; then
        return 0
    fi

    run_stage "Frontend: Node version" check_node
    run_stage "Frontend: install packages" in_frontend npm ci --no-audit --no-fund
    has_frontend_packages=true
}

verify_repository() {
    run_stage "Repository: PostgreSQL image tag" check_postgres_tag
    run_stage "Repository: limits of the app container" check_app_limits
    run_stage "Repository: Docker is running" check_docker
    run_stage "Repository: secret scan" scan_secrets
}

verify_backend() {
    run_stage "Backend: Docker is running" check_docker
    run_stage "Backend: restore tools" dotnet tool restore
    run_stage "Backend: build" dotnet build FamilyMemories.slnx
    run_stage "Backend: format" dotnet format FamilyMemories.slnx --verify-no-changes
    run_stage "Backend: tests" dotnet test --solution FamilyMemories.slnx --no-build
}

verify_frontend() {
    install_frontend_packages
    run_stage "Frontend: lint" in_frontend npm run lint
    run_stage "Frontend: format" in_frontend npm run format:check
    run_stage "Frontend: typecheck" in_frontend npm run typecheck
    run_stage "Frontend: tests" in_frontend npm test
    run_stage "Frontend: build" in_frontend npm run build
}

verify_browser() {
    install_frontend_packages
    run_stage "Browser: install Chromium" in_frontend npx playwright install chromium
    run_stage "Browser: tests" in_frontend npm run e2e
}

groups=("$@")
if [[ ${#groups[@]} -eq 0 ]]; then
    groups=("${ALL_GROUPS[@]}")
fi

for group in "${groups[@]}"; do
    case "$group" in
        repository | backend | frontend | browser) ;;
        *)
            echo "Unknown group: $group. Use: ${ALL_GROUPS[*]}" >&2
            exit 2
            ;;
    esac
done

for group in "${groups[@]}"; do
    "verify_$group"
done

printf '\nAll checks passed: %s\n' "${groups[*]}"

#!/usr/bin/env bash
# The speed tests (SPEC-007 T7-206, T7-303). See README.md. Needs Docker, Node and the frontend's packages.
#
#   tests/speed/run.sh up                          build the image and fill it with invented data
#   tests/speed/run.sh app [image]                 the same data with the current commit, or with another image
#   tests/speed/run.sh measure <mode> [options]    mode: check, open or scroll
#   tests/speed/run.sh down                        remove everything that "up" made
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

readonly IMAGE="family-memories:speed"
readonly STATE="${TMPDIR:-/tmp}/fm-speed"
export FM_SPEED_PORT="${FM_SPEED_PORT:-8088}"
export FM_POSTGRES="$(sed -nE 's/^ *image: *(postgres:[^[:space:]]+).*/\1/p' infra/compose.dev.yml)"
export FM_MEMORY="$(sed -nE 's/^ *mem_limit: *([0-9]+[mg]).*/\1/p' infra/home-server/compose.yml)"
readonly URL="http://127.0.0.1:$FM_SPEED_PORT"

fail() {
    printf 'FAILED: %s\n' "$1" >&2
    exit 1
}

# Git Bash would turn container paths such as /data into Windows paths
dc() {
    MSYS_NO_PATHCONV=1 docker compose --file tests/speed/compose.yml "$@"
}

sql() {
    dc exec -T db psql --quiet --no-psqlrc -v ON_ERROR_STOP=1 -U family_memories family_memories "$@"
}

new_token() {
    head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n'
}

hash_of() {
    printf '%s' "$1" | sha256sum | cut -d ' ' -f 1
}

start_app() {
    local attempt
    dc up --detach app >/dev/null 2>&1
    for attempt in {1..90}; do
        if curl --silent --fail --max-time 5 "$URL/api/health/ready" >/dev/null 2>&1; then
            return 0
        fi
        sleep 1
    done
    dc logs --tail 30 app >&2
    fail "the application did not start"
}

build() {
    echo "==> Image: build"
    docker build --quiet --build-arg COMMIT="$(git rev-parse HEAD)" --tag "$IMAGE" . >/dev/null
}

# Only while the database stays the same: this does not migrate
app() {
    [[ -f "$STATE/token" ]] || fail "run 'tests/speed/run.sh up' first"
    if [[ -n "${1:-}" ]]; then
        docker tag "$1" "$IMAGE"
    else
        build
    fi
    # Docker may have been restarted since "up"
    dc up --detach --wait db >/dev/null 2>&1 || fail "the database did not start"
    start_app
    printf 'Ready at %s: ' "$URL"
    curl --silent --fail "$URL/version.json"
}

up() {
    local folder free member admin uid
    for folder in . "${SYSTEMDRIVE:+/c}"; do
        [[ -n "$folder" ]] || continue
        free="$(df -Pk "$folder" | awk 'NR == 2 { print $4 }')"
        ((free >= 5 * 1024 * 1024)) || fail "less than 5 GB free on the disk of '$folder'"
    done
    [[ -z "$(docker volume ls --quiet --filter label=com.docker.compose.project=fm-speed)" ]] ||
        fail "the environment exists already; run 'tests/speed/run.sh down' first"

    build
    uid="$(MSYS_NO_PATHCONV=1 docker run --rm --entrypoint id "$IMAGE" -u)"
    export FM_APP_UID="$uid"

    echo "==> Database: start and migrate"
    dc up --detach --wait db >/dev/null 2>&1
    dc run --rm -T migrate >/dev/null
    dc run --rm -T --user 0 files chown "$uid:$uid" /data/photos

    echo "==> People: 50"
    mkdir -p "$STATE"
    member="$(new_token)"
    admin="$(new_token)"
    printf '%s' "$member" >"$STATE/token"
    printf '%s' "$admin" >"$STATE/admin-token"
    sql -v member_hash="$(hash_of "$member")" -v admin_hash="$(hash_of "$admin")" -f - <tests/speed/people.sql
    start_app

    echo "==> Photos: 24 uploaded and rendered by the application"
    FM_SPEED_URL="$URL" FM_SPEED_TOKEN="$member" node tests/speed/make-photos.mjs

    echo "==> Data: 5,000 posts with 30,000 photos"
    dc stop app >/dev/null 2>&1
    sql -f - <tests/speed/data.sql
    sql -c 'COPY speed_links TO STDOUT' | dc run --rm -T files perl -e "$(cat tests/speed/link-photos.pl)"
    sql -c 'DROP TABLE speed_links'
    start_app
    sql -t -A -F ' ' -c "SELECT 'people', count(*) FROM members UNION ALL SELECT 'posts', count(*) FROM posts
        UNION ALL SELECT 'photos', count(*) FROM photos UNION ALL SELECT 'posted', count(*) FROM post_photos"
    printf '\nReady at %s\n' "$URL"
}

measure() {
    [[ -f "$STATE/token" ]] || fail "run 'tests/speed/run.sh up' first"
    local sample=""
    if [[ "${1:-}" == "check" ]]; then
        sample="$(sql -t -A -c "SELECT string_agg(id::text, ',') FROM
            (SELECT id FROM photos ORDER BY random() LIMIT 100) AS sample")"
    fi
    FM_SPEED_URL="$URL" FM_SPEED_TOKEN="$(cat "$STATE/token")" FM_SPEED_SAMPLE="$sample" \
        node tests/speed/measure.mjs "$@"
}

# Only what belongs to this project: never "docker system prune"
down() {
    dc --profile tools down --volumes --remove-orphans
    docker image rm "$IMAGE" >/dev/null 2>&1 || true
    rm -rf "$STATE"
}

case "${1:-}" in
    up) up ;;
    app)
        shift
        app "$@"
        ;;
    measure)
        shift
        measure "$@"
        ;;
    down) down ;;
    *) fail "use: tests/speed/run.sh up | app [image] | measure <check|open|scroll> | down" ;;
esac

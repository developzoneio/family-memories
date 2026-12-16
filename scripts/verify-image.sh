#!/usr/bin/env bash
# Builds the production image and checks it against a disposable database (SPEC-003 T3-103). Needs Docker only.
#
#   scripts/verify-image.sh            build and check, as family-memories:local
#   scripts/verify-image.sh <image>    the same, with another name
set -euo pipefail

# Git Bash would turn container paths such as /migrate into Windows paths
export MSYS_NO_PATHCONV=1

cd "$(dirname "${BASH_SOURCE[0]}")/.."

readonly IMAGE="${1:-family-memories:local}"
readonly RUN_ID="fm-image-check-$$"
readonly COMMIT="$(git rev-parse HEAD)"
readonly POSTGRES="$(sed -nE 's/^ *image: *(postgres:[^[:space:]]+).*/\1/p' infra/compose.dev.yml)"
# The application runs here with the limits of the home server
readonly MEMORY="$(sed -nE 's/^ *mem_limit: *([0-9]+[mg]).*/\1/p' infra/home-server/compose.yml)"
readonly LIMITS=(--memory "${MEMORY:?compose.yml has no mem_limit}" --cap-drop ALL --security-opt no-new-privileges:true)
readonly CONNECTION="Host=db;Database=family_memories;Username=check;Password=check"

cleanup() {
    docker rm --force --volumes "$RUN_ID-app" "$RUN_ID-db" "$RUN_ID-photo" "$RUN_ID-readonly" >/dev/null 2>&1 || true
    docker network rm "$RUN_ID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
    printf 'FAILED: %s\n' "$1" >&2
    docker logs --tail 30 "$RUN_ID-app" >&2 2>/dev/null || true
    exit 1
}

# Runs a command repeatedly until it succeeds, for at most 60 attempts one second apart
wait_for() {
    local attempt
    for attempt in {1..60}; do
        if "$@" >/dev/null 2>&1; then
            return 0
        fi
        sleep 1
    done
    return 1
}

# Prints the status code and then the body of an address of the running application
get() {
    curl --silent --max-time 10 --write-out '%{stderr}%{http_code} ' "http://127.0.0.1:$port$1" 2>&1
}

expect() {
    local path="$1" status="$2" text="$3" answer
    answer="$(get "$path")" || true
    if [[ "$answer" != *"$status "* || "$answer" != *"$text"* ]]; then
        fail "$path should return $status with '$text', but returned: $answer"
    fi
    echo "  $path returns $status"
}

migrate() {
    docker run --rm --network "$RUN_ID" --env ConnectionStrings__Database="$CONNECTION" \
        --entrypoint /migrate/migrate "$IMAGE"
}

has_stopped() {
    [[ "$(docker inspect --format '{{.State.Running}}' "$1")" == "false" ]]
}

echo "==> Image: build"
docker build --quiet --build-arg COMMIT="$COMMIT" --tag "$IMAGE" .

echo "==> Image: does not run as root"
user="$(docker run --rm --entrypoint id "$IMAGE" -u)"
[[ "$user" != "0" ]] || fail "the image runs as root"

echo "==> Image: holds the licences of the image library"
docker run --rm --entrypoint grep "$IMAGE" -qi libde265 /app/licenses/Magick.NET.txt || fail "the licences are missing"

echo "==> Image: reads a HEIC photo"
# Copied and not mounted: mounting a Windows folder needs a different path in Git Bash
docker create --name "$RUN_ID-photo" "${LIMITS[@]}" "$IMAGE" check-photo /tmp/portrait.heic /tmp/portrait.webp >/dev/null
docker cp --quiet tests/fixtures/photos/portrait.heic "$RUN_ID-photo:/tmp/portrait.heic"
photo="$(docker start --attach "$RUN_ID-photo" 2>&1)" || fail "the HEIC photo: $photo"
[[ "$photo" == *"upright: 3024 x 4032 px. WebP: 1536 x 2048 px"* ]] || fail "the HEIC photo has the wrong size: $photo"
echo "  $photo"

echo "==> Image: does not start with a photo folder that it cannot write"
docker run --detach --name "$RUN_ID-readonly" --tmpfs /data/photos:ro --env Photos__Folder=/data/photos \
    --env ConnectionStrings__Database="$CONNECTION" "$IMAGE" >/dev/null
wait_for has_stopped "$RUN_ID-readonly" || fail "the application started with a read-only photo folder"
# Without -q, for the same reason as below
docker logs "$RUN_ID-readonly" 2>&1 | grep "'Photos:Folder' names a folder that cannot be written" >/dev/null ||
    fail "the reason for not starting is not clear: $(docker logs --tail 10 "$RUN_ID-readonly" 2>&1)"

echo "==> Image: migrations run twice"
docker network create "$RUN_ID" >/dev/null
docker run --detach --name "$RUN_ID-db" --network "$RUN_ID" --network-alias db \
    --env POSTGRES_DB=family_memories --env POSTGRES_USER=check --env POSTGRES_PASSWORD=check "$POSTGRES" >/dev/null
# Over TCP: the temporary server that initializes the database listens on a socket only
wait_for docker exec "$RUN_ID-db" psql -h 127.0.0.1 -U check family_memories -c 'SELECT 1' ||
    fail "the database did not start"
migrate || fail "the first migration run"
second="$(migrate 2>&1)" || fail "the second migration run: $second"
[[ "$second" == *"already up to date"* ]] || fail "the second migration run changed something: $second"

echo "==> Image: pages and health"
docker run --detach --name "$RUN_ID-app" --network "$RUN_ID" --publish 127.0.0.1::8080 "${LIMITS[@]}" \
    --tmpfs /data/photos --env Photos__Folder=/data/photos \
    --env ConnectionStrings__Database="$CONNECTION" "$IMAGE" >/dev/null
port="$(docker port "$RUN_ID-app" 8080/tcp | sed 's/.*://')"
wait_for curl --silent --fail "http://127.0.0.1:$port/api/health/live" || fail "the application did not start"
expect / 200 '<div id="root">'
expect /any/page 200 '<div id="root">'
expect /version.json 200 "\"$COMMIT\""
expect /api/unknown 404 ''
expect /api/health/live 200 healthy
expect /api/health/ready 200 healthy
# Without -q, which stops reading early: docker would then fail to write, and pipefail would report that
docker logs "$RUN_ID-app" 2>&1 | grep "Commit=$COMMIT" >/dev/null || fail "the startup log does not name the commit"
docker stop "$RUN_ID-db" >/dev/null
expect /api/health/live 200 healthy
expect /api/health/ready 503 unhealthy

printf '\nThe image passed every check: %s\n' "$IMAGE"

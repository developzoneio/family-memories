# The production image: the API, the frontend it serves, and the migration program (SPEC-003 plan §6).
#
#   docker build --build-arg COMMIT=<full SHA> --tag family-memories .
#
# scripts/verify-image.sh builds and tests it; CI publishes it for every commit of main. Every base image is pinned by digest.

# ---- Frontend ----
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS frontend
WORKDIR /src
COPY src/frontend/package.json src/frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY src/frontend/ ./
RUN npm run build

# ---- Backend ----
# Microsoft publishes no image of the SDK version in global.json, so .dockerignore leaves that file out
FROM mcr.microsoft.com/dotnet/sdk:10.0@sha256:aff8e56307cc2389d1b07d60a2d9512402361d445be6e24630e1edf89ae50bcd AS backend
ARG COMMIT
WORKDIR /src
RUN echo "$COMMIT" | grep -Eq '^[0-9a-f]{40}$' || (echo "COMMIT must be a full SHA" >&2; exit 1)
COPY Directory.Build.props .editorconfig ./
COPY .config/ .config/
RUN dotnet tool restore
COPY src/backend/ src/backend/
# For this platform only: the image library brings its own files for each one, about 240 MB in total
RUN dotnet publish src/backend/FamilyMemories.Api --configuration Release --output /out/app \
        --runtime linux-x64 --self-contained false -p:SourceRevisionId="$COMMIT"
# The tool starts the API's configuration, which requires a connection string, but it never connects
RUN ConnectionStrings__Database="Host=unused;Database=unused" \
    dotnet ef migrations bundle --configuration Release --output /out/migrate/migrate \
        --project src/backend/FamilyMemories.Infrastructure --startup-project src/backend/FamilyMemories.Api
COPY --from=frontend /src/dist/ /out/app/wwwroot/
RUN printf '{"commit":"%s"}\n' "$COMMIT" >/out/app/wwwroot/version.json

# ---- Production image ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble@sha256:e4f02c02f087efd118ac2d279306df7ef2c686945dd9e42e53a5666564830cd7
WORKDIR /app
COPY --from=backend /out/migrate/ /migrate/
COPY --from=backend /out/app/ ./
# The ordinary user of the base image; it owns none of the files above and so cannot change them
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "FamilyMemories.Api.dll"]

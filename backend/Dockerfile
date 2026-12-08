# uv pinned and copied in rather than installed over the network at build
# time: the resolver version is part of the build, not whatever the internet
# serves today. Bump it together with the lockfile.
FROM ghcr.io/astral-sh/uv:0.13.12 AS uv

FROM python:3.12-slim AS base

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    # The virtualenv lives OUTSIDE /app on purpose. docker-compose.dev.yml
    # bind-mounts the host's ./backend over /app, which would otherwise hide
    # a /app/.venv completely and leave the container with no dependencies
    # at all — the failure would look like a corrupt image rather than a
    # shadowed path.
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    # Use the interpreter this image already ships. Without this uv is free
    # to fetch a standalone build of its own, so the tested Python and the
    # shipped Python could silently diverge.
    UV_PYTHON_DOWNLOADS=never \
    # Copy instead of hardlink: the cache and the venv are on different
    # layers, where hardlinking just prints a warning and falls back anyway.
    UV_LINK_MODE=copy \
    PATH="/opt/venv/bin:$PATH"

RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=uv /uv /usr/local/bin/uv

# Dependencies first, from the lockfile and nothing else, before any source
# is copied — this is the layer that makes a source-only change a cache hit.
#
# --locked: fail if uv.lock disagrees with pyproject.toml instead of quietly
#   resolving something new, so a build can never install a set of versions
#   nobody committed.
# --no-dev: leave the test group out of the production image, which is what
#   the old requirements.txt / requirements-dev.txt split was for.
# --no-install-project: the app is run from /app, which is already on
#   sys.path; installing it as a distribution would bake a second, stale
#   copy of the source into site-packages and shadow the dev bind mount.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project

RUN useradd --create-home --uid 10001 aurum

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
    CMD curl -f http://localhost:8000/api/health || exit 1

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]

# ---------------------------------------------------------------------------
# Development image: dependencies + the test group, and no source at all.
#
# The source is expected to arrive as a bind mount (docker-compose.dev.yml),
# which is the whole point — a code change needs no rebuild. Built without
# that mount this image has an empty /app and uvicorn will not find `app`,
# which is intended rather than a bug.
#
# Baking pytest in here replaces the old "pip install --user
# -r requirements-dev.txt, once per container lifetime, and remember it
# again after every restart" dance in tests/README.md.
FROM base AS dev
RUN uv sync --locked --no-install-project
USER aurum

# ---------------------------------------------------------------------------
# Production image. Last stage, so it is what `docker compose build backend`
# produces by default.
FROM base AS runtime

COPY . .

# Drop root. The app never writes to disk (PYTHONDONTWRITEBYTECODE above, no
# uploads, no local cache), so it only needs read access to /app — which is
# why the source stays root-owned and is merely readable here. Anything that
# manages to execute code in this container now lands as an unprivileged user
# instead of root, which is the difference between a bad day and a container
# escape.
#
# The venv at /opt/venv is root-owned and read-only to this user for the same
# reason: nothing at runtime may install or replace a package.
#
# Note for running the test suite (see tests/README.md): the test
# dependencies are not here. Use the `dev` stage above — via `make test` or
# the dev compose overlay — rather than installing anything into a running
# production container.
USER aurum

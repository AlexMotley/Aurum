# Backend tests

Real integration tests against a real Postgres database — a dedicated
`aurum_test` database created fresh, migrated, and dropped again on every
run. They never touch the real `aurum` database or its data: the app's
`lifespan` startup (which seeds against the real DB) is never triggered, and
every route's DB dependency is overridden to point at `aurum_test` instead.

## Running

From the repo root, with the stack up (`make up`):

```bash
make test-backend
```

That is `docker compose ... exec -T backend python -m pytest -q` against the
dev stack. The tests run inside the `backend` container because that is the
only place with network access to Postgres.

There is nothing to install first. The dev image (the `dev` stage in
backend/Dockerfile) has pytest baked in from the `dev` dependency group in
pyproject.toml, and the dev overlay bind-mounts your working copy over
`/app` — so editing a test takes effect immediately, with no rebuild and no
per-container setup step.

To run a subset, or with more output, go through the container directly:

```bash
docker compose exec backend python -m pytest -v tests/test_transactions.py
```

Two details that both come from the container running as an unprivileged user
(`aurum`, uid 10001 — see backend/Dockerfile) rather than root:

- `python -m pytest` rather than a bare `pytest` is habit, not a
  requirement: the venv at `/opt/venv` is on `PATH`, so both work.
- The bind mount is read-only, so pytest cannot write `/app/.pytest_cache`.
  The dev overlay sets `PYTEST_ADDOPTS=-p no:cacheprovider` to keep that
  from becoming a warning on every run.

### Without the dev stack

Running the production image instead (`make up-prod`, or a plain
`docker compose up -d`) leaves you with no pytest in the container — by
design, so a self-hosted install ships no test runner. Use the dev stack for
tests rather than installing anything into a running production container.

## Adding a test

- Use the `client` fixture (an `httpx.AsyncClient` wired to the app) to hit
  the API the same way the frontend does — prefer this over reaching into
  services/models directly, so tests keep verifying the actual contract.
- `account_id` and `categories` fixtures give you the same default
  account/categories a real fresh install seeds.
- Every table is truncated and reseeded before each test (see
  `conftest.py::_clean_database`), so tests don't need to worry about
  leftover state or guess at IDs from a previous test.

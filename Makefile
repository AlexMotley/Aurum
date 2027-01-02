# Aurum — one entry point per routine job, run from the repo root.
#
# Every target here drives the DEV stack: docker-compose.yml plus
# docker-compose.dev.yml, passed with explicit -f so a fresh clone works with
# nothing to set up first. The dev overlay bind-mounts ./backend into the
# container, so backend code changes need no rebuild (see that file).
#
# Production is deliberately a separate, shorter path — `make up-prod`, or
# plain `docker compose up -d`, both of which run the immutable baked image
# with no reloader and no host mount.

COMPOSE_DEV  := docker compose -f docker-compose.yml -f docker-compose.dev.yml
COMPOSE_PROD := docker compose -f docker-compose.yml

.DEFAULT_GOAL := help
# Frontend checks run in the image's build stage rather than on the host:
# there is no npm here (node is installed, npm is not), and the container is
# the same toolchain CI uses.
FRONTEND_IMAGE := aurum-frontend-check

.PHONY: help up up-backend up-frontend up-prod down down-v restart build logs ps shell migrate lint test test-unit test-backend frontend-image smoke

help: ## Show this help
	@grep -hE '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "} {printf "  \033[1m%-14s\033[0m %s\n", $$1, $$2}'

up: ## Start the whole dev stack (db, backend with live reload, web)
	$(COMPOSE_DEV) up -d --build

up-backend: ## Start only db + backend, with live reload
	$(COMPOSE_DEV) up -d --build backend

up-frontend: ## Rebuild and start only the frontend, without dependencies
	$(COMPOSE_DEV) up -d --build --no-deps web

up-prod: ## Start the stack the way a self-hosted install runs it (baked image)
	$(COMPOSE_PROD) up -d --build

down: ## Stop the stack, keeping the database
	$(COMPOSE_DEV) down

# Guarded on purpose. The aurum_pgdata volume is the real database — on a
# developer's own machine that is their actual financial history, and there
# is no undo. `make down` is the one you want; this one needs saying twice.
down-v: ## Stop the stack AND delete the database volume (needs CONFIRM=yes)
	@if [ "$(CONFIRM)" != "yes" ]; then \
		echo "Refusing: this deletes the aurum_pgdata volume, i.e. all transactions,"; \
		echo "accounts and crypto holdings in this instance. There is no undo."; \
		echo "Export from Settings first if you want a copy, then run:"; \
		echo "    make down-v CONFIRM=yes"; \
		exit 1; \
	fi
	$(COMPOSE_DEV) down -v

restart: ## Recreate the backend container (for a dependency or Dockerfile change)
	$(COMPOSE_DEV) up -d --build --force-recreate backend

build: ## Rebuild images without starting anything
	$(COMPOSE_DEV) build

logs: ## Follow logs from every service
	$(COMPOSE_DEV) logs -f

ps: ## Show service status
	$(COMPOSE_DEV) ps

shell: ## Open a shell in the backend container
	$(COMPOSE_DEV) exec backend sh

migrate: ## Apply Alembic migrations (the backend also does this on boot)
	$(COMPOSE_DEV) exec backend alembic upgrade head

frontend-image:
	@docker build --quiet --target build -t $(FRONTEND_IMAGE) ./frontend >/dev/null

lint: frontend-image ## Type-check the frontend (tsc -b --noEmit)
	docker run --rm $(FRONTEND_IMAGE) npm run lint

# Needs the stack up (`make up`): the tests build and drop a real aurum_test
# database, and the backend container is the only place with network access to
# Postgres. pytest is baked into the dev image, so there is nothing to install.
test-backend: ## Run the backend test suite inside the container
	$(COMPOSE_DEV) exec -T backend python -m pytest -q

test-unit: frontend-image ## Run the frontend unit tests (vitest)
	docker run --rm $(FRONTEND_IMAGE) npm run test

test: test-backend test-unit ## Run both test suites

# Retries rather than asserting once: run straight after `make up` the
# backend is still applying migrations, and a smoke check that fails because
# it asked too early is worse than no smoke check at all.
smoke: ## Check that the API and the web frontend answer
	@for i in $$(seq 1 30); do \
		if $(COMPOSE_DEV) exec -T backend python -c \
			"import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health').status == 200 else 1)" \
			>/dev/null 2>&1; then echo "api   200"; break; fi; \
		if [ $$i = 30 ]; then echo "api   FAILED (no 200 after 30 tries)"; exit 1; fi; \
		sleep 1; \
	done
	@printf 'web   '; curl -s -o /dev/null -w '%{http_code}\n' \
		http://127.0.0.1:$${AURUM_WEB_PORT:-3000}/

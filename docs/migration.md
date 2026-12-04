# Migration from the original two projects

Letterwell replaces the former `email-writer-backend` and
`email-writing-assistant` projects. The current backend directory is now the
complete application root. You may rename the directory/repository to
`letterwell` when moving or publishing it; Python imports use the package name,
not the checkout directory name.

## What carries over

- Six tones, with one selected at a time.
- Optional email context, English/Spanish generation, copying, and Cmd/Ctrl+Enter.
- Anthropic as the writing provider, with the key kept server-side.
- `POST /api/generate` returning `{"text":"..."}`.
- Old API clients sending `{"prompt":"..."}` remain supported, with tighter
  validation and the optional deployment access password.

## What changes

| Before | Letterwell |
| --- | --- |
| Express backend and Create React App frontend | One Python/FastAPI package serving its own interface |
| Two runtimes and two hosted origins | One server process and one public origin |
| Browser builds the provider prompt | Python builds structured email prompts |
| `window.claude` compatibility shim | Direct same-origin `fetch` to `/api/generate` |
| Build-time `REACT_APP_API_URL` | No browser API URL configuration |
| Hard-coded provider model | `ANTHROPIC_MODEL` in private deployment config |
| API key supplied by original developer | Each deployment owner provides their own key in `.env` |
| Separate SSL/Nginx instructions | Supplied Docker/Caddy HTTPS setup, or systemd/Caddy |
| `/` returns API metadata | `/` serves the email editor |
| 10 MB JSON allowance, broad prompt API | Bounded UTF-8 body, structured fields, legacy compatibility |
| Port 3001 and browser dev port 3000 | Port 8000 locally; HTTPS 443 publicly |
| Partial localization and duplicated CSS | Complete English/Spanish interface and one stylesheet |

The rewrite does not add a mailbox connection, sending, accounts, persistent
history, multiple AI providers, or browser-supplied provider keys.

## Migrate a deployment

1. Keep the old deployment available while configuring a new checkout of
   Letterwell. Copy its Anthropic key privately into the new `.env`; do not copy
   a secret into tracked files.
2. Configure `ANTHROPIC_MODEL` to a model your account supports. The old code used
   `claude-sonnet-4-20250514` regardless of its README's model claims.
3. Choose an `ACCESS_TOKEN` if the public site should require a shared password.
4. Follow the root README to bring up Letterwell on a new hostname, or stop the
   old frontend/proxy services before reusing their hostname/ports.
5. Check health, readiness, and one real generation. Then switch DNS/bookmarks
   and any external clients to the new origin.
6. Retire the old Express/React deployments after validating the new site. Remove
   obsolete `REACT_APP_API_URL`, `ALLOWED_ORIGINS`, and `NODE_ENV` settings.

No database migration is required because the original project stored no email
history. Client rate-limit counters are ephemeral and reset on process restart.

## Local source preservation

Before replacing the old backend source, snapshots of both original codebases
were saved locally under `.original-projects/`. These archives exclude `.env`,
IDE files, and dependencies. They are ignored by Git and excluded from Docker
builds. The separate original frontend directory was left intact. The original
backend's private config, if present, is backed up as `.env.pre-letterwell`; the
migrated `.env` retains its API key and uses the new defaults. These private local
backups are not part of the distributable repository.

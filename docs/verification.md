# Rewrite verification

Verified locally on 2026-12-03 with Python 3.14:

- `pytest -q`: **73 passed**. All external provider responses were simulated.
- `ruff check src tests` and `ruff format --check src tests`: passed.
- `npm test`: **10 passed**, covering Chromium desktop and mobile emulation.
- `npm run format:check`: passed.
- Python wheel built; a wheel installed into a separate directory served all
  assets and completed a fake-provider generation outside the source tree.
- Local and production Compose configurations validated with Docker Compose
  2.39.4. The production model has no published app port; the local app port binds
  only to loopback. Caddy is the only publicly published production service.
- Both Caddy configurations validated with Caddy 2.10.2.
- Desktop/mobile screenshots visually inspected; desktop preview included in README.
- Distributable source/wheel checked to exclude private configuration and local
  source backups.
- Independent code review completed; all three material findings were reproduced
  and fixed: invalid upstream Unicode, unsupported access passwords, and config
  overwrite in setup instructions.

Not verified locally: an actual Linux container build/start (no Docker daemon is
installed), real HTTPS certificate issuance/DNS, or a billable live Anthropic call.
The included GitHub Actions workflow performs a Linux Docker smoke test and
Python 3.12/3.14 checks when run on your Git host. The deployment README includes
health, readiness, HTTPS, and live generation checks for your chosen server/key.

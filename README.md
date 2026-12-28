# Letterwell

**Your thoughts. A little more considered.**

Letterwell turns rough notes into a polished email using Anthropic Claude. Choose
one of six tones, optionally paste the email you are replying to, and generate an
English or Spanish draft. Edit it, then open a new message in your mail app or
copy a reply into the original conversation.
Letterwell does not send email or connect to a mailbox.

This is a complete rewrite of the former Express backend and React frontend as
**one Python application in one repository**. FastAPI serves both the interface
and API. There is no frontend build, Node.js runtime requirement, database, or
separate frontend hosting service.

**Every deployment uses its owner's Anthropic API key**, supplied in a private
`.env` configuration file or environment variables. No source changes are needed.
Visitors never receive the provider key. Their requests use the host's key and
are billed to the host's Anthropic account.

![Letterwell desktop interface](docs/images/letterwell.png)

## Contents

- [Features and architecture](#features-and-architecture)
- [Run locally with Python](#run-locally-with-python)
- [Run locally with Docker](#run-locally-with-docker)
- [Deploy a Linux server with Docker and HTTPS](#deploy-a-linux-server-with-docker-and-https)
- [Deploy without Docker: systemd and Caddy](#deploy-without-docker-systemd-and-caddy)
- [Other container hosts](#other-container-hosts)
- [Configuration](#configuration)
- [API](#api)
- [Operations, updates, and rollback](#operations-updates-and-rollback)
- [Troubleshooting](#troubleshooting)
- [Development and verification](#development-and-verification)
- [Migration](docs/migration.md)

## Features and architecture

- Professional, warm, concise, formal, casual, and persuasive tones.
- English/Spanish interface and output; automatic initial language selection and
  an explicit language switcher.
- Optional original email with clipboard import, local `.eml` preview and manual entry, editable output, one-click copying,
  Cmd/Ctrl+Enter; responsive desktop and mobile layouts.
- Draft history with separate edits, review warnings, recipient and subject for each version.
- Open new messages in the default mail app or copy the full edited body.
- Refine the selected draft with five editing presets or a custom instruction.
- A bilingual review panel flags details missing from or added to a generated draft.
- Server-side prompts and validation, optional shared access password, per-client
  rate limits, request byte limits, concurrent-call limits, and provider timeouts.
- Sanitized error responses; no application storage of notes or generated emails.
- Non-root container, health/readiness endpoints, pinned runtime dependencies,
  HTTPS configuration, and automated Python/browser/container CI checks.

```text
Browser ── HTTPS ── Caddy ── private HTTP ── FastAPI ── HTTPS ── Anthropic
                                            │
                                 HTML + CSS + JavaScript modules
```

```text
.
├── src/letterwell/
│   ├── config.py          # Private deployment settings and validation
│   ├── schemas.py         # Typed API input/output contracts
│   ├── prompts.py         # Email instructions
│   ├── verification/      # Extract and compare structured details
│   ├── provider.py        # Anthropic Messages API boundary
│   ├── limits.py          # Bounded per-client sliding-window limiter
│   ├── middleware.py      # Body limits, password, origin checks, security headers
│   ├── main.py            # App composition, routes, lifecycle
│   ├── __main__.py        # Single-worker server command
│   ├── templates/         # HTML interface
│   └── static/            # Browser interactions, styles, icon
├── tests/                 # Python tests and desktop/mobile browser scenarios
├── deploy/                # Caddy and systemd configuration
├── docs/                  # Migration notes and approved design/implementation plan
├── .github/workflows/     # Automated checks, including a Linux container smoke test
├── .env.example           # Deployment configuration template (no real secrets)
├── pyproject.toml         # Package metadata and development tools
├── requirements.txt       # Exact runtime dependency versions
├── Dockerfile
├── compose.yaml           # Base app; no published ports
├── compose.override.yaml  # Automatic local override; loopback port 8000
└── compose.production.yaml # Explicit production override; Caddy on 80/443
```

`package.json` and `package-lock.json` are only for optional Playwright/Prettier
checks. They are not used to build or serve the application.

## Run locally with Python

Requires **Python 3.12 or newer** and an Anthropic account with API access/credits.
Install Git if you want to clone and update from a Git host. In the commands below,
replace `<your-repository-url>` with the actual URL where you publish this project.
If you already have the source, start in its root directory and skip cloning.
Keep an existing `.env`: the setup below creates it only when absent. Compare
your existing settings with `.env.example` instead of replacing your key.

```bash
git clone <your-repository-url> letterwell
cd letterwell
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install --no-deps -e .
if [ ! -f .env ]; then cp .env.example .env; fi
chmod 600 .env
```

These commands use a POSIX shell (Linux/macOS/WSL). For PowerShell, activate
`.venv\Scripts\Activate.ps1`, use `if (!(Test-Path .env)) { Copy-Item .env.example .env }`
for the conditional file copy, and omit the Unix `chmod` command.

Edit `.env` using your text editor:

```dotenv
ANTHROPIC_API_KEY=your-real-anthropic-api-key
ANTHROPIC_MODEL=claude-sonnet-5-5
```

Get a key from the [Claude Console](https://platform.claude.com/). Choose a model
available to your account using the [official model list](https://platform.claude.com/docs/en/models/overview).
The default model is configurable because availability changes over time.

```bash
python -m letterwell
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Stop with Ctrl+C.
The installed `letterwell` command is equivalent. No Node.js command is needed.
The page and liveness check work without a key, but generation requires a valid,
funded key. `/ready` verifies configuration presence, not key validity or credit.

If `.env` already exists from the old backend, do not overwrite your only key
copy with `cp`. Compare it with `.env.example`; the rewrite uses `PORT=8000` and
ignores the old `NODE_ENV` and `ALLOWED_ORIGINS` settings.

## Run locally with Docker

Requires Docker Engine/Desktop and Docker Compose v2. Configure `.env` as above.
The image contains Python and all application assets.

```bash
docker compose up -d --build --wait
curl --fail http://127.0.0.1:8000/health
docker compose logs -f app
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The local override binds the
port to loopback only. HTTP on localhost supports the clipboard API; a remote
plain-HTTP address may not. Use HTTPS for a remote deployment.

```bash
docker compose down
```

## Deploy a Linux server with Docker and HTTPS

This is the recommended self-hosting path. Use a Linux server you can SSH into,
a domain you control, and an Anthropic API key. The example uses Ubuntu 24.04 LTS.
Only Caddy is reachable publicly; the Python app has no published production port.
Caddy provisions and renews certificates automatically when DNS and public ports
are correctly configured. See [Caddy's HTTPS requirements](https://caddyserver.com/docs/automatic-https).

### 1. Prepare DNS and networking

Create an `A` record such as `mail.example.com` pointing at your server's public
IPv4 address. Add an `AAAA` record only if the server has working public IPv6.
Allow inbound **TCP 80 and 443** in the server provider's firewall. UDP 443 is
optional for HTTP/3. Keep SSH accessible. Do not expose port 8000.

Start with a DNS-only record if your DNS provider also offers a proxy/CDN. The
provided setup assumes browsers connect directly to Caddy; adding another proxy
requires deliberately configuring its trusted addresses and client-IP handling.

### 2. Install Docker Engine and Compose

If already installed, skip this step. These Ubuntu commands follow the
[official Docker installation instructions](https://docs.docker.com/engine/install/ubuntu/).
Resolve any conflicting old Docker packages according to that guide first.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF_DOCKER
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF_DOCKER
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
docker compose version
```

The following commands use `sudo docker` rather than granting your login account
access to the Docker socket. Docker restarts the services on boot using their
`restart: unless-stopped` policies.

If you use UFW, allow SSH before enabling it:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

Docker-published ports have their own firewall behavior. This configuration
publishes only the intended Caddy ports in production, rather than relying on
UFW to hide an exposed application port.

### 3. Put the project on the server

```bash
sudo mkdir -p /opt/letterwell
sudo chown "$USER":"$(id -gn)" /opt/letterwell
git clone <your-repository-url> /opt/letterwell
cd /opt/letterwell
if [ ! -f .env ]; then cp .env.example .env; fi
chmod 600 .env
nano .env
```

Set at least these values:

```dotenv
ANTHROPIC_API_KEY=your-real-anthropic-api-key
ANTHROPIC_MODEL=claude-sonnet-5-5
DOMAIN=mail.example.com
ACME_EMAIL=you@example.com
ACCESS_TOKEN=replace-with-a-long-random-password
```

Generate a password locally with Python:

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(32))'
```

Give visitors the shared `ACCESS_TOKEN` password, **not** your Anthropic API key.
Leave `ACCESS_TOKEN` empty only if you intentionally want an open site using your
paid key. The password is held in browser memory for the current page and is
sent only to your server over HTTPS. There are no visitor accounts.

Do not commit `.env` or copy it into the image. `.gitignore` and the Docker build
allowlist exclude it. Environment variables take precedence over the file.

### 4. Validate and start production

Always specify **both production files**. This deliberately excludes the automatic
local `compose.override.yaml`, so port 8000 is not published.

```bash
sudo docker compose -f compose.yaml -f compose.production.yaml config --quiet
sudo docker compose -f compose.yaml -f compose.production.yaml up -d --build --wait
sudo docker compose -f compose.yaml -f compose.production.yaml ps
sudo docker compose -f compose.yaml -f compose.production.yaml logs --tail=100 app caddy
```

The app's healthcheck checks process liveness; Caddy starts after it becomes
healthy. Caddy's `/data` volume holds its certificates. Do not remove that volume
during routine updates. `config --quiet` validates without printing resolved
secrets; avoid sharing the output of a plain `docker compose config` command.

If switching an existing local stack on the same machine to production, run
`docker compose down` first, then use the explicit production commands above.
If something else already occupies ports 80/443, use that existing proxy instead
of starting a second one, or move it before proceeding.

### 5. Verify the deployment

```bash
curl --fail https://mail.example.com/health
curl --fail https://mail.example.com/ready
curl -I http://mail.example.com
```

Expected: health returns `{"status":"ok",...}`, readiness returns
`{"status":"ready"}`, and HTTP redirects to HTTPS. Then open the site, enter
the access password, and generate a short test email. **That final generation
is a real, billable Anthropic request.** Check your provider account for usage.

To check readiness inside the app container without exposing its port:

```bash
sudo docker compose -f compose.yaml -f compose.production.yaml exec app \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/ready').read().decode())"
```

Certificate issuance needs correct DNS and reachable challenge ports. See the
troubleshooting section if HTTPS does not come up immediately.

## Deploy without Docker: systemd and Caddy

Use this alternative on Ubuntu 24.04+ with Python 3.12+. Do not run it alongside
the Docker deployment on the same ports. The provided service runs one Uvicorn
worker as an unprivileged user, with Caddy proxying loopback port 8000.

### 1. Install the application

```bash
sudo apt-get update
sudo apt-get install -y python3 python3-venv git
sudo useradd --system --user-group --home-dir /opt/letterwell --shell /usr/sbin/nologin letterwell
sudo git clone <your-repository-url> /opt/letterwell
sudo python3 -m venv /opt/letterwell/.venv
sudo /opt/letterwell/.venv/bin/pip install -r /opt/letterwell/requirements.txt
sudo /opt/letterwell/.venv/bin/pip install --no-deps /opt/letterwell
if [ ! -f /opt/letterwell/.env ]; then sudo cp /opt/letterwell/.env.example /opt/letterwell/.env; fi
sudo nano /opt/letterwell/.env
sudo chown root:letterwell /opt/letterwell/.env
sudo chmod 640 /opt/letterwell/.env
sudo cp /opt/letterwell/deploy/letterwell.service /etc/systemd/system/letterwell.service
sudo systemctl daemon-reload
sudo systemctl enable --now letterwell
sudo systemctl status letterwell
curl --fail http://127.0.0.1:8000/health
```

Configure your own `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, and `ACCESS_TOKEN` in
`.env`. `DOMAIN` and `ACME_EMAIL` are Compose settings; for this alternative put
the hostname and contact email directly in the Caddyfile below. The service sets
`HOST`, `PORT`, and `TRUSTED_PROXY_IPS` explicitly, overriding the file.

### 2. Install and configure Caddy

Install the official system package following
[Caddy's Debian/Ubuntu instructions](https://caddyserver.com/docs/install#debian-ubuntu-raspbian).
That package includes the `caddy` systemd service. Configure DNS and ports as in
the Docker instructions, then:

```bash
sudo cp /opt/letterwell/deploy/Caddyfile.systemd /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile
# Replace mail.example.com and you@example.com with your real values.
sudo caddy fmt --overwrite /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
curl --fail https://mail.example.com/health
curl --fail https://mail.example.com/ready
```

The application trusts forwarded headers only from loopback, and the supplied
Caddy configuration overwrites incoming forwarding headers. Keep the app bound
to `127.0.0.1`. Logs are available through:

```bash
sudo journalctl -u letterwell -f
sudo journalctl -u caddy -f
```

## Other container hosts

Build the root `Dockerfile`. Provide `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, and
optionally `ACCESS_TOKEN` through the platform's private environment/secret
settings. The image binds `0.0.0.0` and reads `PORT`, defaulting to 8000. Set the
HTTP healthcheck path to `/health`; use `/ready` if you want configuration
presence to gate traffic. The host must provide HTTPS and outbound access to
`api.anthropic.com:443`. No persistent application disk or database is needed.

Set `TRUSTED_PROXY_IPS` to the platform's actual proxy addresses if client-IP rate
limiting is needed. Do not use `*` when clients can reach the app directly or
supply unsanitized forwarding headers. The provided production Compose uses `*`
only on its dedicated app/Caddy network with no published app port. Avoid
combining this setting with `uvicorn --workers` or horizontal autoscaling until
you replace the in-memory limiter with shared storage.

## Configuration

Settings are loaded at process startup. Restart Python/systemd, or recreate the
Compose app, after changing them. Keys are case-insensitive in `.env`; the names
below are the documented interface. Do not surround API values with angle
brackets or leave example placeholder values in place.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | empty | Required for generation. The deployment owner's key, kept on the server. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Anthropic Messages model ID available to your account. |
| `ACCESS_TOKEN` | empty | Optional shared visitor password. Empty, or 1–256 visible ASCII characters without whitespace. A long URL-safe random value is recommended. |
| `HOST` | `127.0.0.1` | Python listen address; container sets `0.0.0.0`. |
| `PORT` | `8000` | Python listen port; supplied Compose files force `8000`. |
| `TRUSTED_PROXY_IPS` | empty | Uvicorn trusted proxy IPs/CIDRs; empty disables proxy-header trust. |
| `REQUEST_TIMEOUT_SECONDS` | `60` | Total provider deadline, from 0 to 180 seconds exclusive of 0. |
| `MAX_CONCURRENT_REQUESTS` | `4` | Maximum provider calls in progress in this instance. |
| `MAX_OUTPUT_TOKENS` | `2000` | Output budget; 100–8000. Truncated responses are reported as errors. |
| `RATE_LIMIT_REQUESTS` | `20` | Generation attempts per client IP per window, including failed passwords. |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Sliding rate-limit window. |
| `RATE_LIMIT_MAX_CLIENTS` | `10000` | Bounded client tracking. New clients are refused while the table is full. |
| `MAX_BODY_BYTES` | `128000` | Maximum generation JSON size in UTF-8 bytes, including streamed bodies. |
| `DOMAIN` | none | Production Compose only: hostname, without scheme or path. |
| `ACME_EMAIL` | none | Production Compose only: certificate contact email. |
| `IMAGE_TAG` | `local` | Compose image tag, useful for immutable release/update workflows. |

Application limits are **5,000 characters for notes**, **10,000 for original-email
context or a draft to refine**, **500 for custom instructions** and **50,000
for the legacy prompt API**. The byte limit is independent:
multibyte text can reach it sooner. Browser text fields may count surrogate pairs
as two characters; the API counts Unicode code points. An instance admits at most
four simultaneous provider calls by default; extra calls receive 503 rather
than entering an unbounded queue. Local limits are shared by people behind the
same client IP, and reset when the process restarts.

Letterwell uses **Anthropic's Messages API**, not a Claude web subscription or a
browser integration. Other providers' keys are not interchangeable with an
Anthropic API key. There are no automatic paid-request retries. If a browser
request is interrupted, the provider may still finish and bill its work; retry
only when you want another generation. Use your provider's spending controls for
an account-wide budget. Rate limiting alone is not an account-wide spending cap.

Only the interface language preference is saved in browser local storage.
Letterwell keeps notes, reply context, drafts, recipients, subjects and the
access password in page memory and does not log request bodies. Generating a
draft sends the notes and any included original email to Anthropic under its data
policies. Refining sends the selected draft, including manual edits, and any
custom instruction you apply. The password goes only to the Letterwell server. Configure
custom proxies and observability systems accordingly.

### Including an original email

Copy the message you want to answer, then choose **Paste email**. Letterwell
reads plain text only when you ask. Review or edit the message before
generating. If the browser blocks clipboard access, type or paste directly
into **Original email**. You can also open **Replying to something?** for
manual entry without requesting clipboard access.

**Original email included** and the character count stay visible when you
collapse the field. Choose **Review** to reopen it or **Remove** to exclude
it from the next request. Replacing an existing email from the clipboard
requires confirmation. Removal keeps your notes and draft history intact.

While the browser is reading, generation waits. Choose **Cancel paste** or
edit the original email to ignore a late clipboard result. If a paste would
exceed the displayed limit, shorten the text and try again. Letterwell keeps
the existing message instead of inserting a partial email.

### Importing a saved email

Choose **Import .eml** or drop one saved message into the reply area. Review
the sender, subject and editable plain text. You can shorten a long message
to fit the original-email limit. Choose **Use as original email** to insert
the reviewed text. Replacing an existing email requires confirmation.
**Cancel import** discards the preview. Editing the original email during
an import also cancels it.

The file stays on your device. Letterwell displays headers as plain text,
ignores attachments and nested messages, and never uses the sender as a
recipient. Links and remote images in the message are never opened.
Only the reviewed text enters the original-email field. **Write my email**
then sends that field with your notes. Check for private information in
quoted threads and signatures before generating.

The importer accepts one `.eml` file up to 2 MiB and selects the first
eligible `text/plain` body. It skips named files and attachments. HTML-only
messages, unsupported formats such as `.msg`, and unreadable messages need
manual entry. Copy the visible text from your mail app and paste it into
**Original email**. Parsing runs for at most five seconds in a dedicated
browser worker, with a 128 KiB combined header budget, 100 MIME parts and
12 levels of nesting. The parser counts a minimum of 64 bytes per header line.

### Opening a draft in your mail app

For a new message, choose **Add recipient or subject** to enter one plain
email address and a single-line subject. Both fields are optional. Each
new message starts with blank fields. A refinement inherits the selected
draft’s recipient and subject locally. Switching drafts restores that
draft’s edits and addressing fields. Clearing drafts or reloading removes
them from Letterwell. The fields stay out of generation requests.

**Open in Mail** passes the visible draft, recipient and subject to your
configured mail handler through a [mailto link](https://www.rfc-editor.org/rfc/rfc6068).
Review the message in your mail app before sending. Letterwell cannot tell
whether the app opened or the message was sent. Your mail app may save a draft
according to its own settings.

If nothing opens, use **Copy email**. Letterwell also offers copying when
the encoded link exceeds 1,800 characters, a conservative compatibility limit.
Copying preserves the full body. Add multiple recipients, display names or
internationalized addresses in the mail app.

Drafts generated with an original email show **Copy reply**. Paste the text
into the existing thread in your mailbox. Changing the notes or original
email later leaves the selected draft’s actions unchanged.

## API

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/` | Browser editor |
| `GET` | `/health` | Liveness; does not call Anthropic |
| `GET` | `/ready` | 200 if a non-placeholder key is configured, otherwise 503 |
| `GET` | `/api/config` | Non-secret browser capabilities and limits |
| `POST` | `/api/generate` | Generate or refine an email body |

```bash
curl --fail-with-body http://127.0.0.1:8000/api/generate \
  -H 'Content-Type: application/json' \
  -d '{"thoughts":"Thank Sam for the meeting. I will reply by Friday.","tone":"warm","context":"","locale":"en-US"}'
```

If password protection is enabled, add `X-Access-Token: YOUR_ACCESS_PASSWORD`.
Do not put a real password into a shared terminal history; for routine use, prefer
the browser form. API callers must use HTTPS outside localhost. Browser requests
must be same-origin; no CORS wildcard is enabled. Non-browser clients may omit
`Origin` but still need the password if configured.

Success: `{"text":"Hello Sam, ..."}`. Errors use
`{"error":"A safe explanation","code":"machine_readable_code"}`. Common
statuses are 401 (access password), 413 (request bytes), 415 (not JSON), 422
(invalid input/refusal), 429 (local/provider limit), 502 (provider failure),
503 (configuration/concurrency), and 504 (timeout). Rate-limit responses include
`Retry-After`. Unknown paths receive 404.

Legacy clients can still submit `{"prompt":"Write a thank-you email"}` to the
same endpoint. `prompt` must appear by itself; do not mix it with structured
fields. This compatibility path still enforces access, body, and rate limits.
The old `/` API information page is now the application interface.

### Refining an email

Use **Shorter**, **Warmer** or **Fix grammar** below a draft. **More options**
also offers **More formal**, **More natural** and a custom instruction.
Each action requests one new version from Anthropic. You can keep editing
while you wait. If you switch drafts, the custom instruction clears.

Send the following JSON to the same `POST /api/generate` endpoint to refine a draft.

```json
{
  "action": "refine",
  "draft": "Thank you for the invitation. Friday at 2 PM works for me.",
  "style": "warmer",
  "locale": "en-US"
}
```

Include `action`, a nonblank `draft` and one `style` from `shorter`, `warmer`,
`formal`, `natural`, `grammar` or `custom`. Only `custom` accepts and requires
a nonblank `instruction`. The locale defaults to `en-US` and also supports
`es-ES`. The editor uses the original draft’s locale even if you switch
the interface language. The server rejects extra fields and mixed requests.
`GET /api/config` exposes `max_draft_length` and `max_instruction_length`
in Unicode code points. The usual password, rate and request size limits apply.

### Incomplete responses

Letterwell accepts nonempty text only when Anthropic reports
[`end_turn`](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons).
It discards partial text without adding a draft or retrying the paid request.

| Provider stop reason | HTTP status | Error code |
| --- | --- | --- |
| `max_tokens` or `model_context_window_exceeded` | 502 | `output_truncated` |
| `refusal` | 422 | `provider_refusal` |
| `server_timeout` | 504 | `provider_timeout` |
| Missing, malformed or unsupported reason (including `pause_turn` and `tool_use`) | 502 | `provider_response` |

### Keeping drafts while you write

Each successful generation adds a draft. Use the arrows above the editor
to revisit earlier versions, including your edits. **Write my email** uses
your notes, tone, reply context and language. Refinement uses the selected
text and editing choice. It excludes notes, reply context, addressing fields
and other drafts. Switching drafts makes no request.

If you type in the draft or switch versions while waiting, the editor stays
where you left it. Choose **View new draft** to open the result. A failed
request leaves the history untouched. Each draft keeps the warnings from
its own generation.

History lives in page memory only. **Clear drafts** asks for confirmation,
then removes all drafts and edits while keeping the input fields. Reloading
the page also discards the history.

### Checking draft details

Structured requests can return an optional `warnings` array alongside `text`.
For example, if the notes say “Budget $2,500” and the draft says “Budget $3,000”,
the response includes the following information.

```json
{
  "text": "Budget $3,000",
  "warnings": [
    {"kind": "amount", "missing": ["$2,500"], "added": ["$3,000"]}
  ]
}
```

The server compares the generated draft against the submitted notes without
another model call. A missing detail appeared in the notes but is absent from
the draft. A new detail appeared in neither the notes nor the original email.
Details from the original email are optional. Repeated values count once.
Legacy prompts and drafts without differences retain the text-only response.

The checker recognizes common dates, times, USD/EUR/GBP amounts, percentages,
email addresses, HTTP(S) links and phone numbers. It treats `$2,500` and
`USD 2500.00` as equivalent. Slash dates use month/day in English and day/month
in Spanish. Two-digit years are interpreted as 2000–2099.

Review the results yourself. Formats can be ambiguous, and the checker cannot
tell whether two amounts swapped roles or whether a promise changed. After you
edit the draft, the panel hides because it checked only the generated text.
A refinement compares its result with the exact text you submitted for
editing. **View draft** takes you back to the source version. A repeated
mistake can escape this comparison. Expand the earlier warnings to see
details flagged before the refinement, even if the new check found none.

### Updating the bundled email parser

The wheel and Docker image include the browser ES modules and license from
[PostalMime 4.3.1](https://www.npmjs.com/package/postal-mime/v/4.3.1)
(MIT-0) under `src/letterwell/static/vendor/postal-mime/`. The worker loads
them from Letterwell only after file selection. No CDN, Node runtime or
content security policy exception is needed.

To reproduce the checked-in files from the repository root, run these commands.

```bash
npm pack postal-mime@4.3.1 --ignore-scripts --pack-destination /tmp
python3 scripts/vendor_postal_mime.py /tmp/postal-mime-4.3.1.tgz
git diff -- src/letterwell/static/vendor/postal-mime/
```

For an upgrade, review the upstream license and changes. Verify the release
and its `dist.integrity` value on npm before updating the version and SHA-512
in the script. The script checks the archive before copying the unbundled
modules and removes source map references. Check for obsolete modules when
upgrading. The worker uses the pinned parser’s internal MIME tree because
its combined text can contain HTML-derived text. Recheck that interface
and run `npx playwright test -g "eml import"` before shipping an update.

## Operations, updates, and rollback

### Logs and health

```bash
cd /opt/letterwell
sudo docker compose -f compose.yaml -f compose.production.yaml ps
sudo docker compose -f compose.yaml -f compose.production.yaml logs -f --tail=100 app caddy
```

Container logs rotate at 10 MB, with three files per service. Healthchecks use
`/health`; they do not spend provider tokens. Docker's restart policy restarts a
process that exits, but does not by itself restart an unhealthy live process.
External monitoring should check `/health` and alert on failures. `/ready` does
not detect a revoked key, account credit issues, or provider downtime.

### Update a production Docker deployment

Use a clean, committed checkout. Save the current image under its commit before
updating, and keep its release files for rollback:

```bash
cd /opt/letterwell
PREVIOUS_RELEASE=$(git rev-parse --short HEAD)
sudo docker image tag letterwell:local "letterwell:$PREVIOUS_RELEASE"
git pull --ff-only
sudo docker compose -f compose.yaml -f compose.production.yaml config --quiet
sudo docker compose -f compose.yaml -f compose.production.yaml up -d --build --wait
curl --fail https://mail.example.com/health
```

This example assumes you deploy the default `IMAGE_TAG=local`. If you set a custom
tag, use that image name instead. If your Git host uses release tags, deploying
specific tags/commits gives a clearer release history than tracking a branch.
A rebuild of the same Python source uses the pinned runtime requirements; the
base Python image can receive upstream patch updates.

Rollback to the saved code/config and image (replace `PREVIOUS_COMMIT`):

```bash
git checkout PREVIOUS_COMMIT
sudo env IMAGE_TAG=PREVIOUS_COMMIT docker compose -f compose.yaml -f compose.production.yaml up -d --no-build --wait
curl --fail https://mail.example.com/health
```

Use the same short commit string saved above as both `PREVIOUS_COMMIT` values.
Run `git switch <your-branch>` before a later `git pull`. Returning to a previous
image does not restore a changed `.env`, so back up configuration separately.

After a config-only change, recreate the app; a plain `restart` does not reload
Compose's `env_file` into an existing container:

```bash
sudo docker compose -f compose.yaml -f compose.production.yaml up -d --force-recreate app
```

If changing `DOMAIN` or `ACME_EMAIL`, recreate `caddy` as well.

### Update systemd deployment

```bash
cd /opt/letterwell
sudo git pull --ff-only
sudo .venv/bin/pip install -r requirements.txt
sudo .venv/bin/pip install --no-deps --force-reinstall .
sudo systemctl restart letterwell
curl --fail https://mail.example.com/health
```

For rollback, check out the previous commit and rerun its requirements/package
installation and restart commands. Keep `.env` outside version control.

### Backups and shutdown

Back up your Git repository, private `.env`, and any custom deployment settings.
For Docker, also retain the `letterwell_caddy_data` volume so certificate state
survives rebuilding the server. The application has no email database to back up.
Store secret backups privately, separately from public source archives.

```bash
sudo docker compose -f compose.yaml -f compose.production.yaml down
```

Do not add `--volumes` during routine shutdown; that removes certificate storage.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `/ready` returns 503 | Set a real `ANTHROPIC_API_KEY`; recreate/restart the app. Empty/example values do not count as configured. |
| Generation says API key rejected | Check the host's key/account and `ANTHROPIC_MODEL`. A visitor password is not an API key. |
| Model unavailable | Choose an enabled model ID from the official Anthropic model list; restart. |
| 429 responses | Wait for `Retry-After`; check local per-IP limits and provider usage/credits. A shared NAT/proxy can put several users in one bucket. |
| Every user shares one limit | Review your proxy trust settings and ensure only the trusted proxy reaches the app. |
| 503 busy | Calls in progress reached `MAX_CONCURRENT_REQUESTS`; retry later or tune capacity to the provider's limits. |
| Timeouts / 502 | Verify outbound DNS/TLS access to `api.anthropic.com:443`; inspect status-only app logs and provider status. |
| Truncated output | Shorten the notes or original email. If the output token limit was reached, consider increasing `MAX_OUTPUT_TOKENS` within your budget. |
| Copy does not work | Use HTTPS or localhost; grant browser clipboard access, or select and copy the output manually. |
| HTTPS certificate fails | Verify A/AAAA records, TCP 80/443 reachability, another process on these ports, and Caddy logs. |
| Origin rejected | Serve page and API on the same origin. Ensure the proxy forwards Host and the actual scheme as supplied configs do. |
| Config change has no effect | Recreate Docker containers with `up -d --force-recreate`; restart the systemd/Python process. |
| `python -m letterwell` is missing | Activate the correct virtual environment and install the package from the root containing `pyproject.toml`. |
| Local port is occupied | Change `PORT` for direct Python. For local Docker, change only the host side of `127.0.0.1:8000:8000`. |

Do not paste `.env`, resolved Compose configuration, access passwords, or provider
keys into public bug reports. Sanitized status codes and application versions are
enough to start diagnosing a failure.

## Development and verification

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -e '.[dev]'
ruff check src tests
ruff format --check src tests
pytest -q
python -m build
```

For optional browser tests, install a supported Node.js LTS release, then:

```bash
npm ci
npx playwright install chromium
npm test
npm run format:check
```

The browser test server uses a **fake provider and fake key** and never reads
`.env`. Python tests also isolate configuration and fake the external HTTP
boundary. Browser tests cover desktop/mobile layouts, generation through the
app, all tones, Spanish output requests, local email file preview, clipboard import and removal,
draft-specific mail links, refinement, warning history, copying edited text, safe text display,
errors, and repeated shortcuts. Python tests cover contracts, key configuration,
provider failures/deadlines, passwords, request sizes, limits, and concurrency.

GitHub Actions runs Python checks on 3.12/3.14, browser checks, Compose validation,
and an actual Linux Docker build/start/health/assets smoke test. It needs no
provider secrets. A successful automated fake-provider test verifies the
integration contract, not a particular real key, model entitlement, or live
provider availability. Perform the billable deployment smoke test yourself after
configuring your account.

To update runtime dependencies, resolve the project's runtime requirements in a
clean environment, refresh `requirements.txt` with all exact transitive versions,
and rerun the Python, browser, packaging, and container checks before deploying.

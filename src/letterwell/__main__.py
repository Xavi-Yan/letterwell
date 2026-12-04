"""Run with python -m letterwell or the installed letterwell command."""

import uvicorn

from letterwell.config import Settings
from letterwell.main import create_app


def main() -> None:
    settings = Settings()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        workers=1,
        proxy_headers=bool(settings.trusted_proxy_ips),
        forwarded_allow_ips=settings.trusted_proxy_ips,
        access_log=False,
    )


if __name__ == "__main__":
    main()

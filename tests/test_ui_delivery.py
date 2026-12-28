import httpx
from fastapi.testclient import TestClient

from letterwell.config import Settings
from letterwell.main import create_app


def test_packaged_page_and_assets_are_served_without_secrets():
    app = create_app(
        Settings(_env_file=None, anthropic_api_key="never-send-to-browser"),
        transport=httpx.MockTransport(lambda r: httpx.Response(500)),
    )
    with TestClient(app) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert "Letterwell" in page.text
        assert "never-send-to-browser" not in page.text
        for path, content_type in [
            ("/static/app.js", "javascript"),
            ("/static/reply-context.js", "javascript"),
            ("/static/eml.js", "javascript"),
            ("/static/eml-worker.js", "javascript"),
            ("/static/vendor/postal-mime/postal-mime.js", "javascript"),
            ("/static/vendor/postal-mime/LICENSE.txt", "text/plain"),
            ("/static/refine.js", "javascript"),
            ("/static/mailto.js", "javascript"),
            ("/static/styles.css", "text/css"),
            ("/static/icon.svg", "image/svg+xml"),
        ]:
            response = client.get(path)
            assert response.status_code == 200
            assert content_type in response.headers["content-type"]
            assert "never-send-to-browser" not in response.text

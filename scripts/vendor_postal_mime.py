"""Copy the verified browser distribution from an npm pack tarball, without running it."""

import base64
import hashlib
import json
import sys
import tarfile
from pathlib import Path

VERSION = "4.3.1"
SHA512 = "O254tjdWcKUUEtZ6M0/PlXnxIoPMjDMfOnxiKS6Ag8/BPqPQUFuZ7O6HJRG8/0fItz6pZH5pwL/2w28osfe2fQ=="
DEST = Path(__file__).resolve().parents[1] / "src/letterwell/static/vendor/postal-mime"


def vendor(archive: Path) -> None:
    if hashlib.sha512(archive.read_bytes()).digest() != base64.b64decode(SHA512):
        raise ValueError("Archive does not match the pinned npm integrity value")
    with tarfile.open(archive) as tar:
        package = json.load(tar.extractfile("package/package.json"))
        if (package["name"], package["version"], package["license"]) != (
            "postal-mime",
            VERSION,
            "MIT-0",
        ):
            raise ValueError("Unexpected package, version or license")
        DEST.mkdir(parents=True, exist_ok=True)
        for member in tar:
            path = Path(member.name)
            if path.parent == Path("package/dist/esm") and path.suffix == ".js":
                data = tar.extractfile(member).read()
                # The optional debugging maps are not shipped with the app.
                (DEST / path.name).write_bytes(
                    data.split(b"//# sourceMappingURL=")[0].rstrip() + b"\n"
                )
        (DEST / "LICENSE.txt").write_bytes(tar.extractfile("package/LICENSE.txt").read())


if __name__ == "__main__":
    vendor(Path(sys.argv[1]))

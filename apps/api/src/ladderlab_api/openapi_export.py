"""Write the OpenAPI schema to a file for `pnpm gen:api`.

Needs no server or database, so a placeholder DATABASE_URL is set before import.
"""

import json
import os
import sys
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "postgresql://schema:export@localhost/schema")

from ladderlab_api.main import app  # noqa: E402


def main() -> None:
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("openapi.json")
    target.write_text(json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {target}")


if __name__ == "__main__":
    main()

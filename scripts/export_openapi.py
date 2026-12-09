"""Export FastAPI OpenAPI schema deterministically without booting live backing services."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "api" / "src"))
sys.path.insert(0, str(ROOT / "services" / "ai" / "src"))
sys.path.insert(0, str(ROOT / "services" / "worker" / "src"))

from projectra_api.main import create_app  # noqa: E402


def main() -> None:
    app = create_app()
    schema = app.openapi()
    out_path = ROOT / "packages" / "contracts" / "openapi.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(schema, indent=2) + "\n")
    print(f"Wrote OpenAPI schema to {out_path}")


if __name__ == "__main__":
    main()

"""Bundle static site files and the Telegram contact endpoint for Sites."""
from base64 import b64encode
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
source_paths = [
    "index.html", "style.css", "app.js", "content.js", "flight-scene.js",
    "vendor/three.module.min.js", "vendor/three.core.min.js", "vendor/three-LICENSE.txt",
]
types = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".txt": "text/plain; charset=utf-8",
    ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
}
asset_paths = set(source_paths)
for name in source_paths[:4]:
    asset_paths.update(re.findall(r"assets/[\w.-]+\.(?:webp|png|jpg)", (dist / name).read_text(encoding="utf-8")))
assets = {
    "/" + name: [types[Path(name).suffix], b64encode((dist / name).read_bytes()).decode("ascii")]
    for name in sorted(asset_paths)
}
output = dist / "server" / "index.js"
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text("const ASSETS = " + json.dumps(assets, separators=(",", ":")) + ";\n"
                  + (root / "worker" / "index.mjs").read_text(encoding="utf-8"), encoding="utf-8")
manifest = dist / ".openai" / "hosting.json"
manifest.parent.mkdir(parents=True, exist_ok=True)
manifest.write_bytes((root / ".openai" / "hosting.json").read_bytes())

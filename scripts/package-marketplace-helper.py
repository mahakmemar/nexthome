"""Build deterministic customer-store and developer-test extension archives."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
source = root / "browser-extension" / "marketplace-helper"
outputs = root / "public" / "downloads"
outputs.mkdir(parents=True, exist_ok=True)
files = ["manifest.json", "background.js", "protocol.js", "onboarding.js", "bridge.js", "form.js", "marketplace.js", "README.md", "icons/icon-16.png", "icons/icon-48.png", "icons/icon-128.png"]
manifest = json.loads((source / "manifest.json").read_text())

for developer in [False, True]:
    filename = "swapcommunity-marketplace-helper.zip" if developer else "swapcommunity-marketplace-helper-store.zip"
    with ZipFile(outputs / filename, "w", compression=ZIP_DEFLATED) as archive:
        for name in files:
            data = (source / name).read_bytes()
            if name == "manifest.json" and developer:
                dev = json.loads(json.dumps(manifest))
                preview = "https://omarchy.tail7e0158.ts.net/*"
                dev["host_permissions"].append(preview)
                dev["content_scripts"][0]["matches"].append(preview)
                data = (json.dumps(dev, indent=2) + "\n").encode()
            path = f"swapcommunity-marketplace-helper/{name}" if developer else name
            entry = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    print(f"Packaged {filename}")

"""Rebuild the downloadable, deterministic unpacked browser extension."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
source = root / "browser-extension" / "marketplace-helper"
output = root / "public" / "downloads" / "swapcommunity-marketplace-helper.zip"
output.parent.mkdir(parents=True, exist_ok=True)
files = ["manifest.json", "background.js", "protocol.js", "bridge.js", "form.js", "marketplace.js", "README.md"]
with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
    for name in files:
        entry = ZipInfo(f"swapcommunity-marketplace-helper/{name}", (2026, 1, 1, 0, 0, 0))
        entry.compress_type = ZIP_DEFLATED
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, (source / name).read_bytes())
print(f"Packaged {len(files)} files into {output.name}")

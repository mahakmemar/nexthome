"""Create a consistent SQLite snapshot and upload it to the private GCS bucket."""

import gzip
import hashlib
import json
import os
import shutil
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from google.cloud import storage
from google.oauth2 import service_account


def snapshot(source: Path, destination: Path) -> None:
    # mode=ro refuses to create an empty source if the volume/path is wrong.
    with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True, timeout=30)) as live:
        with closing(sqlite3.connect(destination)) as copy:
            live.backup(copy, pages=256, sleep=0.1)
            if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("SQLite snapshot failed its integrity check")
            if copy.execute("PRAGMA foreign_key_check").fetchone() is not None:
                raise RuntimeError("SQLite snapshot failed its foreign key check")
            tables = {row[0] for row in copy.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not {"User", "Ad", "_prisma_migrations"}.issubset(tables):
                raise RuntimeError("SQLite snapshot is missing application tables")


def main() -> None:
    os.umask(0o077)
    source = Path(os.environ.get("SQLITE_SOURCE", "/database/app.db"))
    bucket = os.environ["GCS_BACKUP_BUCKET"]
    credentials = service_account.Credentials.from_service_account_file(
        os.environ["GOOGLE_APPLICATION_CREDENTIALS"],
        scopes=["https://www.googleapis.com/auth/devstorage.read_write"],
    )
    client = storage.Client(project=credentials.project_id, credentials=credentials)
    now = datetime.now(timezone.utc)
    name = f"nexthome/sqlite/{now:%Y/%m/%d}/app-{now:%Y%m%dT%H%M%SZ}-{uuid4().hex[:8]}.db.gz"
    with tempfile.TemporaryDirectory(prefix="nexthome-backup-") as temp:
        db = Path(temp) / "app.db"
        snapshot(source, db)
        compressed = Path(temp) / "app.db.gz"
        with db.open("rb") as src, gzip.open(compressed, "wb") as dst:
            shutil.copyfileobj(src, dst)
        with compressed.open("rb") as payload:
            digest = hashlib.file_digest(payload, "sha256").hexdigest()
        blob = client.bucket(bucket).blob(name)
        blob.metadata = {"sha256": digest, "sqlite-integrity": "ok", "snapshot-utc": now.isoformat()}
        blob.upload_from_filename(
            str(compressed), content_type="application/gzip",
            if_generation_match=0, checksum="crc32c", timeout=120,
        )
        print(json.dumps({"status": "uploaded", "object": f"gs://{bucket}/{name}",
                          "bytes": blob.size, "generation": blob.generation,
                          "crc32c": blob.crc32c, "sha256": digest}), flush=True)


if __name__ == "__main__":
    main()

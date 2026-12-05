# Hourly SQLite backups

Production runs `nexthome-backup.timer` on the EC2 host at the top of every UTC
hour. It is enabled at boot and catches up once after missed schedules. The
oneshot service retries failures after five minutes, up to three starts per
hour. Its shared deployment lock prevents overlapping migrations and snapshots.

Each run mounts `nexthome_data` read-only as UID 1000 and uses SQLite's online
backup API, followed by integrity, foreign-key and application-table checks.
It compresses the snapshot and uploads it with CRC32C validation and SHA-256
metadata to:

`gs://theswapcommunity-sqlite-backups/nexthome/sqlite/YYYY/MM/DD/app-<UTC timestamp>-<unique ID>.db.gz`

The bucket is private, in `us-west1`, with uniform bucket access and enforced
public access prevention. There is no automatic expiration of backup objects.
The uploader service account is
`nexthome-backup@theswapcommunity.iam.gserviceaccount.com` and has only
`roles/storage.objectCreator` on this bucket. It cannot read, replace or delete
backups. Its key stays at `/home/ec2-user/nexthome/backup/gcs-service-account.json`
on the host, mode 0600, mounted only in the short-lived backup container. It is
excluded from Docker build contexts and must never be committed.

## Operations

Run on the server:

```sh
systemctl list-timers nexthome-backup.timer
sudo journalctl -u nexthome-backup.service --since today
sudo systemctl start nexthome-backup.service
```

The journal records the object name, generation, size and checksums on success.
Failures produce a nonzero service exit status. No external alerting is configured.

To reinstall, copy this directory to `/home/ec2-user/nexthome/backup`, provision
the service-account key there as UID 1000, mode 0600, and run:

```sh
docker build -t nexthome-backup:1 /home/ec2-user/nexthome/backup
sudo install -m 644 /home/ec2-user/nexthome/backup/nexthome-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start nexthome-backup.service
sudo systemctl enable --now nexthome-backup.timer
```

## Restore

Use an administrator's Google Cloud login, not the upload-only service account,
to download the chosen object from the Cloud Storage console or `gcloud storage
cp`. Compare its SHA-256 with the object's `sha256` metadata. Decompress to a
temporary file and run `PRAGMA integrity_check` and `PRAGMA foreign_key_check`
before using it.

To restore production, take the deployment lock, stop the NextHome app, preserve
the current database, and copy the validated database into the `nexthome_data`
volume as `app.db`, owner 1000:1000. Remove any stale `app.db-wal` and `app.db-shm`
files belonging to the replaced database while the app is stopped. Restart the
app with the current release's Compose configuration and verify `/api/health`.
Startup applies any migrations newer than the restored snapshot. Do not overwrite
a running SQLite database.

The initial production object was downloaded independently using the browser's
administrator login and restored into a disposable local database; its SHA-256,
integrity, foreign keys and migration history were verified.

Snapshot tests run without cloud credentials:

```sh
docker run --rm --user 1000:1000 --entrypoint python \
  --mount type=bind,source=/home/ec2-user/nexthome/backup,target=/tests,readonly \
  nexthome-backup:1 -m unittest discover -s /tests -v
```

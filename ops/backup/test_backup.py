import sqlite3
import tempfile
import unittest
from pathlib import Path

from backup import snapshot


class SnapshotTest(unittest.TestCase):
    def test_wal_snapshot_excludes_uncommitted_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "live.db"
            destination = Path(temp) / "copy.db"
            live = sqlite3.connect(source)
            self.addCleanup(live.close)
            live.executescript('''
                PRAGMA journal_mode=WAL;
                PRAGMA wal_autocheckpoint=0;
                CREATE TABLE User(id INTEGER PRIMARY KEY);
                CREATE TABLE Ad(id INTEGER PRIMARY KEY, userId INTEGER REFERENCES User(id));
                CREATE TABLE _prisma_migrations(id TEXT);
                INSERT INTO User VALUES (1);
                INSERT INTO Ad VALUES (1, 1);
            ''')
            live.execute("INSERT INTO User VALUES (2)")
            snapshot(source, destination)
            copy = sqlite3.connect(destination)
            self.addCleanup(copy.close)
            self.assertEqual(copy.execute("SELECT id FROM User").fetchall(), [(1,)])
            self.assertEqual(copy.execute("SELECT userId FROM Ad").fetchall(), [(1,)])
            self.assertEqual(live.execute("SELECT count(*) FROM User").fetchone()[0], 2)

    def test_missing_source_is_not_created(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "missing.db"
            with self.assertRaises(sqlite3.OperationalError):
                snapshot(source, Path(temp) / "copy.db")
            self.assertFalse(source.exists())

    def test_unrelated_database_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "wrong.db"
            sqlite3.connect(source).close()
            with self.assertRaisesRegex(RuntimeError, "missing application tables"):
                snapshot(source, Path(temp) / "copy.db")


if __name__ == "__main__":
    unittest.main()

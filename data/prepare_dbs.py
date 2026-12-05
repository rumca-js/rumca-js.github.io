"""Prepare filtered *.db.zip archives from the newest backup_* directory."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import tempfile
import urllib.request
import zipfile

from linkarchivetools.dbupdate import DbUpdate
from linkarchivetools.tableconfig import get_search_tables


@dataclass(frozen=True)
class DbTargetConfig:
    """Configuration for building a single public *.db.zip archive."""

    zip_name: str
    remove_redundant: bool = True
    truncate_domains: bool = False
    create_tables: bool = False


DB_TARGETS: dict[str, DbTargetConfig] = {
    "awesomelistsdb": DbTargetConfig(zip_name="awesomelists.db.zip"),
    "booksdb": DbTargetConfig(zip_name="books.db.zip", truncate_domains=True),
    "feedsdb": DbTargetConfig(zip_name="feeds.db.zip"),
    "memesdb": DbTargetConfig(zip_name="memes.db.zip"),
    "moviesdb": DbTargetConfig(zip_name="movies.db.zip"),
    "musicdb": DbTargetConfig(zip_name="music.db.zip"),
    "redditdb": DbTargetConfig(zip_name="redditdb.db.zip"),
    "videogamesdb": DbTargetConfig(zip_name="videogamesdb.db.zip"),
    "vrdb": DbTargetConfig(zip_name="vrdb.db.zip"),
    "youtubedb": DbTargetConfig(
        zip_name="youtube.db.zip",
        remove_redundant=False,
        create_tables=True,
    ),
}

TOP_DB_URL = "https://github.com/rumca-js/awesome-database-top/raw/refs/heads/main/internet.db.zip"
TOP_DB_ZIP = "top.db.zip"

SKIPPED_DIRS = {"privatedb", "topdb"}


def parse_backup_date(backup_dir: Path) -> tuple[int, float]:
    """Return a sort key prioritizing YYYY_MM_DD in backup_* names, then mtime."""
    suffix = backup_dir.name.removeprefix("backup_")
    try:
        parsed = datetime.strptime(suffix, "%Y_%m_%d")
        return (1, parsed.timestamp())
    except ValueError:
        return (0, backup_dir.stat().st_mtime)


def find_newest_backup_dir(base_dir: Path) -> Path:
    """Find the newest backup_* directory under base_dir."""
    candidates = [
        path for path in base_dir.iterdir()
        if path.is_dir() and path.name.startswith("backup_")
    ]
    if not candidates:
        raise FileNotFoundError(f"No backup_* directories found in {base_dir}")

    return max(candidates, key=parse_backup_date)


def find_source_db(subdir: Path) -> Path | None:
    """Return the database file in subdir, ignoring table.db."""
    preferred = subdir / f"{subdir.name}.db"
    if preferred.exists():
        return preferred

    candidates = sorted(
        path for path in subdir.glob("*.db")
        if path.is_file() and path.name != "table.db"
    )
    return candidates[0] if candidates else None


def filter_database(db_path: Path, cfg: DbTargetConfig) -> None:
    """Filter, obfuscate, and vacuum a copied SQLite database in place."""
    updater = DbUpdate(db=str(db_path))
    try:
        if cfg.create_tables:
            updater.create_tables()

        if not updater.is_valid():
            raise RuntimeError(f"Invalid database: {db_path}")

        updater.truncate_user_tables()
        updater.truncate_configuration_tables()
        updater.truncate_tables(get_search_tables())
        updater.truncate_dynamic_data()

        if cfg.truncate_domains:
            updater.truncate_tables({"domains"})

        if cfg.remove_redundant:
            updater.delete_entries_redundant()

        updater.obfuscate()
        updater.vacuum()
    finally:
        updater.close()


def build_db_zip(source_db: Path, output_zip: Path, cfg: DbTargetConfig) -> None:
    """Copy source_db to a temp workspace, filter it, and write output_zip."""
    with tempfile.TemporaryDirectory() as tmp_dir:
        work_db = Path(tmp_dir) / source_db.name
        shutil.copy2(source_db, work_db)

        filter_database(work_db, cfg)

        temp_zip = Path(tmp_dir) / output_zip.name
        with zipfile.ZipFile(temp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(work_db, arcname=work_db.name)

        shutil.move(str(temp_zip), str(output_zip))


def download_db_zip(url: str, output_zip: Path) -> None:
    """Download a .db.zip archive atomically into output_zip."""
    with tempfile.TemporaryDirectory() as tmp_dir:
        temp_zip = Path(tmp_dir) / output_zip.name
        with urllib.request.urlopen(url) as response, temp_zip.open("wb") as out_file:
            shutil.copyfileobj(response, out_file)

        shutil.move(str(temp_zip), str(output_zip))


def update_databases_json(
    databases_json: Path,
    updated_zips: dict[str, Path],
) -> None:
    """Update date_updated in databases.json for modified *.db.zip files."""
    if not databases_json.exists() or not updated_zips:
        return

    entries = json.loads(databases_json.read_text(encoding="utf-8"))
    changed = False
    for entry in entries:
        url = entry.get("url", "")
        filename = url.rsplit("/", 1)[-1]
        zip_path = updated_zips.get(filename)
        if zip_path is None or not zip_path.exists():
            continue

        mtime = datetime.fromtimestamp(zip_path.stat().st_mtime, tz=timezone.utc)
        entry["date_updated"] = mtime.strftime("%Y-%m-%dT%H:%M:%SZ")
        changed = True

    if changed:
        databases_json.write_text(json.dumps(entries, indent=2) + "\n", encoding="utf-8")
        print(f"Updated {databases_json.name}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build filtered *.db.zip archives from the newest backup_* directory."
    )
    parser.add_argument(
        "--base-dir",
        type=Path,
        default=Path.cwd(),
        help="Directory containing backup_* folders and output *.db.zip files (default: cwd).",
    )
    parser.add_argument(
        "--backup-dir",
        type=Path,
        default=None,
        help="Explicit backup_* directory to use instead of auto-detecting the newest one.",
    )
    parser.add_argument(
        "--db",
        action="append",
        dest="dbs",
        help="Specific backup subdirectory name(s) to process (e.g. --db awesomelistsdb).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print planned actions without modifying files.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    base_dir = args.base_dir.resolve()
    backup_dir = args.backup_dir.resolve() if args.backup_dir else find_newest_backup_dir(base_dir)
    print(f"Using backup directory: {backup_dir}")

    selected = set(args.dbs) if args.dbs else None
    updated_zips: dict[str, Path] = {}

    for subdir in sorted(p for p in backup_dir.iterdir() if p.is_dir()):
        name = subdir.name
        if selected is not None and name not in selected:
            continue

        if name in SKIPPED_DIRS:
            reason = "downloaded from GitHub" if name == "topdb" else "private"
            print(f"Skipping {name} ({reason})")
            continue

        cfg = DB_TARGETS.get(name)
        if cfg is None:
            print(f"Skipping unconfigured directory: {name}")
            continue

        source_db = find_source_db(subdir)
        if source_db is None:
            print(f"Warning: no non-table.db database file in {subdir}, skipping")
            continue

        output_zip = base_dir / cfg.zip_name
        print(f"Processing {source_db.name} -> {output_zip.name}")
        if not args.dry_run:
            build_db_zip(source_db, output_zip, cfg)
            updated_zips[output_zip.name] = output_zip

    if selected is None or "topdb" in selected or "top" in selected:
        top_output = base_dir / TOP_DB_ZIP
        print(f"Downloading {TOP_DB_URL} -> {top_output.name}")
        if not args.dry_run:
            download_db_zip(TOP_DB_URL, top_output)
            updated_zips[top_output.name] = top_output

    if not args.dry_run:
        update_databases_json(base_dir / "databases.json", updated_zips)
    elif updated_zips or (base_dir / "databases.json").exists():
        print("Would update databases.json")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

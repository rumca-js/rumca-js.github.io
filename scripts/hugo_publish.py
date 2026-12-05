#!/usr/bin/env python3
"""Regenerate the Hugo site in quickstart/ and auto-push changes to GitHub.

Designed to be run manually or from cron. Reads GitHub token/user metadata
from environment variables or standard files in the user's home directory,
and uses GIT_ASKPASS so the token is never stored in .git/config or passed
on the command line.
"""

from __future__ import annotations

import argparse
import json
import netrc
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import urlparse


def _handle_askpass_mode() -> Optional[int]:
    """If invoked by git as GIT_ASKPASS, answer the prompt and return exit code."""
    if os.environ.get("_HUGO_PUBLISH_ASKPASS") != "1":
        return None

    prompt = sys.argv[1].lower() if len(sys.argv) > 1 else ""
    if "username" in prompt:
        print(os.environ.get("_HUGO_PUBLISH_USER", "x-access-token"))
    elif "password" in prompt:
        print(os.environ.get("_HUGO_PUBLISH_TOKEN", ""))
    return 0


def load_github_credentials(
    token_file: Optional[Path] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """Load (username, token) from env vars or files in the user's home dir."""
    home = Path.home()

    # 1. Explicit token file
    if token_file is not None:
        if token_file.is_file():
            token = token_file.read_text(encoding="utf-8").strip()
            if token:
                return None, token
        raise FileNotFoundError(f"Token file not found or empty: {token_file}")

    # 2. Environment variables
    for env_var in ("GITHUB_TOKEN", "GH_TOKEN"):
        val = os.environ.get(env_var, "").strip()
        if val:
            return os.environ.get("GITHUB_USER") or None, val

    # 3. JSON config in home directory (~/.github.json)
    json_path = home / ".github.json"
    if json_path.is_file():
        try:
            data = json.loads(json_path.read_text(encoding="utf-8"))
            token = str(data.get("token", "")).strip()
            user = str(data.get("username", "")).strip() or None
            if token:
                return user, token
        except (OSError, json.JSONDecodeError):
            pass

    # 4. Plain token files in home directory
    for candidate in (
        home / ".github_token",
        home / ".config" / "github" / "token",
    ):
        if candidate.is_file():
            token = candidate.read_text(encoding="utf-8").strip()
            if token:
                return None, token

    # 5. ~/.git-credentials
    git_creds = home / ".git-credentials"
    if git_creds.is_file():
        try:
            for line in git_creds.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                parsed = urlparse(line)
                if parsed.hostname and "github.com" in parsed.hostname and parsed.password:
                    return parsed.username or None, parsed.password
        except OSError:
            pass

    # 6. ~/.netrc
    netrc_path = home / ".netrc"
    if netrc_path.is_file():
        try:
            auth = netrc.netrc(str(netrc_path)).authenticators("github.com")
            if auth and auth[2]:
                return auth[0] or None, auth[2]
        except (OSError, netrc.NetrcParseError):
            pass

    return None, None


def run_cmd(
    cmd: list[str],
    cwd: Path,
    env: Optional[dict[str, str]] = None,
    secret: Optional[str] = None,
) -> subprocess.CompletedProcess[str]:
    """Run a command, capturing output and redacting any secret if it fails."""
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)

    result = subprocess.run(
        cmd,
        cwd=str(cwd),
        env=merged_env,
        text=True,
        capture_output=True,
    )
    if result.returncode != 0:
        stdout = result.stdout
        stderr = result.stderr
        if secret:
            stdout = stdout.replace(secret, "***")
            stderr = stderr.replace(secret, "***")
        raise RuntimeError(
            f"Command failed ({result.returncode}): {' '.join(cmd)}\n"
            f"stdout: {stdout}\nstderr: {stderr}"
        )
    return result


def build_git_env(username: Optional[str], token: Optional[str]) -> dict[str, str]:
    """Build environment variables for non-interactive git operations."""
    env = {"GIT_TERMINAL_PROMPT": "0"}
    if token:
        env.update(
            {
                "GIT_ASKPASS": str(Path(__file__).resolve()),
                "_HUGO_PUBLISH_ASKPASS": "1",
                "_HUGO_PUBLISH_USER": username or "x-access-token",
                "_HUGO_PUBLISH_TOKEN": token,
            }
        )
    return env


def ensure_hugo_binary(hugo_bin: Optional[str]) -> str:
    """Locate the hugo executable."""
    if hugo_bin:
        resolved = shutil.which(hugo_bin) or (hugo_bin if Path(hugo_bin).is_file() else None)
        if resolved:
            return resolved
        raise FileNotFoundError(f"Hugo binary not found: {hugo_bin}")

    for candidate in (
        shutil.which("hugo"),
        "/usr/local/bin/hugo",
        "/usr/bin/hugo",
        "/snap/bin/hugo",
        str(Path.home() / ".local" / "bin" / "hugo"),
    ):
        if candidate and Path(candidate).is_file():
            return candidate

    raise FileNotFoundError(
        "Hugo binary not found in PATH or standard locations. Pass --hugo-bin /path/to/hugo."
    )


def has_public_changes(repo_root: Path) -> bool:
    """Return True if git sees modified or untracked files under quickstart/public/."""
    res = run_cmd(
        ["git", "status", "--porcelain", "--", "quickstart/public/"],
        cwd=repo_root,
    )
    return bool(res.stdout.strip())


def parse_args() -> argparse.Namespace:
    default_repo = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Regenerate Hugo site in quickstart/ and push updates to GitHub."
    )
    parser.add_argument(
        "--repo",
        type=Path,
        default=default_repo,
        help=f"Path to git repository root (default: {default_repo})",
    )
    parser.add_argument(
        "--hugo-bin",
        default=None,
        help="Path to hugo binary (auto-detected if omitted)",
    )
    parser.add_argument(
        "--hugo-args",
        default="--minify --cleanDestinationDir",
        help="Extra arguments passed to hugo (default: '--minify --cleanDestinationDir')",
    )
    parser.add_argument(
        "--remote",
        default="origin",
        help="Git remote name (default: origin)",
    )
    parser.add_argument(
        "--branch",
        default="main",
        help="Git branch to pull/push (default: main)",
    )
    parser.add_argument(
        "--token-file",
        type=Path,
        default=None,
        help="Explicit path to a file containing the GitHub token",
    )
    parser.add_argument(
        "--pull",
        dest="pull",
        action="store_true",
        default=True,
        help="Run 'git pull --ff-only' before regenerating Hugo (default: enabled)",
    )
    parser.add_argument(
        "--no-pull",
        dest="pull",
        action="store_false",
        help="Skip 'git pull --ff-only' before regenerating Hugo",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Build Hugo and check credentials/status without committing or pushing",
    )
    return parser.parse_args()


def main() -> int:
    askpass_exit = _handle_askpass_mode()
    if askpass_exit is not None:
        return askpass_exit

    args = parse_args()
    repo_root = args.repo.resolve()
    quickstart_dir = repo_root / "quickstart"

    if not quickstart_dir.is_dir():
        print(f"Error: quickstart directory not found at {quickstart_dir}", file=sys.stderr)
        return 1

    username, token = load_github_credentials(args.token_file)
    git_env = build_git_env(username, token)

    if args.pull:
        print(f"Pulling latest changes from {args.remote}/{args.branch}...")
        run_cmd(
            ["git", "pull", "--ff-only", args.remote, args.branch],
            cwd=repo_root,
            env=git_env,
            secret=token,
        )

    hugo_bin = ensure_hugo_binary(args.hugo_bin)
    hugo_cmd = [hugo_bin] + [a for a in args.hugo_args.split() if a]
    print(f"Running Hugo: {' '.join(hugo_cmd)} in {quickstart_dir}")
    run_cmd(hugo_cmd, cwd=quickstart_dir)

    if not has_public_changes(repo_root):
        print("No changes in quickstart/public/ after Hugo build. Nothing to commit.")
        return 0

    if args.dry_run:
        token_status = "found" if token else "not found (will rely on existing git auth)"
        print(f"[dry-run] Changes detected in quickstart/public/. GitHub token: {token_status}.")
        return 0

    if not token:
        print(
            "Warning: No GitHub token found in env or home directory; "
            "relying on existing git credential helper / SSH.",
            file=sys.stderr,
        )

    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    commit_msg = f"Regenerate Hugo site ({timestamp})"

    run_cmd(["git", "add", "quickstart/public/"], cwd=repo_root)
    run_cmd(["git", "commit", "-m", commit_msg], cwd=repo_root)

    print(f"Pushing to {args.remote}/{args.branch}...")
    run_cmd(
        ["git", "push", args.remote, args.branch],
        cwd=repo_root,
        env=git_env,
        secret=token,
    )
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

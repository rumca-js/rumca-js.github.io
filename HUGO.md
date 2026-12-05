# Hugo Regeneration & Auto-Push Guide

The Hugo site lives in `quickstart/` and builds static output into `quickstart/public/`.
The helper script [scripts/hugo_publish.py](scripts/hugo_publish.py) regenerates the site, commits any changes under `quickstart/public/`, and pushes them to GitHub using a token read from your home directory.

---

## 1. Prerequisites

- **Hugo** installed (`hugo` in `PATH`, `/usr/local/bin/hugo`, `/usr/bin/hugo`, `/snap/bin/hugo`, or `~/.local/bin/hugo`).
- **Python 3** (standard library only; no extra packages required).
- **Git** configured with `user.name` and `user.email` in the repo or global `~/.gitconfig`:
  ```bash
  git config --global user.name "your-name"
  git config --global user.email "you@example.com"
  ```

---

## 2. GitHub Token Setup (Home Directory)

Create a GitHub Personal Access Token (classic `repo` scope, or fine-grained token with **Contents: Read and write** on `username.github.io`).

[scripts/hugo_publish.py](scripts/hugo_publish.py) checks for credentials in the following order:

1. `--token-file /path/to/token` CLI argument
2. Environment variables: `GITHUB_TOKEN` or `GH_TOKEN` (optional `GITHUB_USER`)
3. `~/.github.json`:
   ```json
   {
     "username": "username",
     "token": "ghp_your_token_here"
   }
   ```
4. `~/.github_token` (plain text file containing only the token)
5. `~/.config/github/token` (plain text file containing only the token)
6. `~/.git-credentials` (entry matching `github.com`)
7. `~/.netrc` (`machine github.com ... password <token>`)

Recommended setup:

```bash
printf '%s\n' 'ghp_your_token_here' > ~/.github_token
chmod 600 ~/.github_token
```

The script passes the token to `git` via `GIT_ASKPASS` at runtime, so the token is never written into `.git/config` or exposed on the command line.

---

## 3. Manual Test

Run a dry run first (builds Hugo and checks whether changes and a token are detected, without committing or pushing):

```bash
python3 /home/hunter/WorkDir/git/username.github.io/scripts/hugo_publish.py --dry-run
```

Run a full build + commit + push:

```bash
python3 /home/hunter/WorkDir/git/username.github.io/scripts/hugo_publish.py --pull
```

Useful options:
- `--pull` — run `git pull --ff-only origin main` before building
- `--hugo-bin /path/to/hugo` — specify Hugo binary explicitly
- `--hugo-args "--minify --cleanDestinationDir"` — customize Hugo CLI flags (default: `--minify --cleanDestinationDir`)
- `--branch main` / `--remote origin` — override target branch or remote
- `--token-file ~/.github_token` — specify a custom token file

---

## 4. Creating a Cron Entry

Open your user crontab:

```bash
crontab -e
```

Add `PATH` at the top (cron runs with a minimal environment) and schedule `hugo_publish.py`.

### Example: Regenerate and push every hour

```cron
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/home/hunter/.local/bin

0 * * * * /usr/bin/flock -n /tmp/hugo_publish.lock /usr/bin/python3 /home/hunter/WorkDir/git/username.github.io/scripts/hugo_publish.py --pull >> /home/hunter/hugo_publish.log 2>&1
```

### Other common schedules

- **Daily at midnight (00:00)**:
  ```cron
  0 0 * * * /usr/bin/flock -n /tmp/hugo_publish.lock /usr/bin/python3 /home/hunter/WorkDir/git/username.github.io/scripts/hugo_publish.py --pull >> /home/hunter/hugo_publish.log 2>&1
  ```
- **Every 15 minutes**: `*/15 * * * * ...`
- **Daily at 03:00**: `0 3 * * * ...`
- **Local Hugo regenerate only (no git push)**:
  ```cron
  0 * * * * cd /home/hunter/WorkDir/git/username.github.io/quickstart && /usr/local/bin/hugo --minify >> /home/hunter/hugo_build.log 2>&1
  ```

### Verify cron is active

```bash
crontab -l
tail -f ~/hugo_publish.log
```

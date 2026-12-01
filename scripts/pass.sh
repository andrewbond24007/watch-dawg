#!/usr/bin/env bash
# One refresh pass, then FinBERT scoring of new headlines, then a commit to the data branch.
# usage: scripts/pass.sh "<commit label>"   env: FAST=1 (quick pass), ONLY=job,job (targeted pass),
# NOSCORE=1 (skip FinBERT), BLS_FORCE=1 (ask BLS even if not due)
label="$1"
node scripts/refresh.mjs data-branch || echo "refresh pass failed"
# FinBERT reads the new headlines, then the mood is recomputed with them (skipped quietly if it fails)
if [ -z "$NOSCORE" ]; then timeout 600 python3 scripts/finbert.py data-branch && node scripts/mood.mjs data-branch || echo "finbert skipped"; fi
cd data-branch || exit 0
git config user.name "watchdawg-bot" && git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A
git diff --cached --quiet && exit 0
git commit -qm "Data refresh $(date -u +%FT%TZ)$label"
git push -q origin data || { sleep 5; git push -q origin data; } || echo "push failed; the next pass will push both"

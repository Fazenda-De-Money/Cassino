#!/usr/bin/env bash
set -euo pipefail

for pair in \
  "4308 gallery-home" \
  "4310 vfair-games-api" \
  "4312 vfair-fake-partner-api" \
  "4322 vfair-mines" \
  "4331 stake-lines" \
  "4332 stake-ways" \
  "4333 stake-cluster" \
  "4334 stake-scatter" \
  "4341 ansonh-plinko" \
  "4342 parol-nights"
do
  port="${pair%% *}"
  label="${pair#* }"
  if nc -z 127.0.0.1 "$port" 2>/dev/null; then
    echo "UP   :$port ($label)"
  else
    echo "DOWN :$port ($label)"
  fi
done

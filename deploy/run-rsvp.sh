#!/bin/sh
set -eu
CONFIG_FILE="$HOME/.config/invitation-api/env"
if [ -f "$CONFIG_FILE" ]; then
  set -a
  . "$CONFIG_FILE"
  set +a
fi
PUBLIC_CONFIG_FILE="$HOME/.config/invitation-api/public"
if [ -f "$PUBLIC_CONFIG_FILE" ]; then
  set -a
  . "$PUBLIC_CONFIG_FILE"
  set +a
fi
TURNSTILE_CONFIG_FILE="$HOME/.config/invitation-api/turnstile"
if [ -f "$TURNSTILE_CONFIG_FILE" ]; then
  set -a
  . "$TURNSTILE_CONFIG_FILE"
  set +a
fi
ADMIN_CONFIG_FILE="$HOME/.config/invitation-api/admin"
if [ -f "$ADMIN_CONFIG_FILE" ]; then
  set -a
  . "$ADMIN_CONFIG_FILE"
  set +a
fi
SMTP_CONFIG_FILE="$HOME/.config/invitation-api/smtp"
if [ -f "$SMTP_CONFIG_FILE" ]; then
  set -a
  . "$SMTP_CONFIG_FILE"
  set +a
fi
export NODE_ENV=production
export PORT=3000
export BIND_HOST=127.0.0.1
export SERVE_STATIC=false
export DB_PATH="$HOME/invitation-api/data/rsvps.sqlite"
exec "$HOME/.local/node/bin/node" "$HOME/invitation-api/server.js"

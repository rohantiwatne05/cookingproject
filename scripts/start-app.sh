#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PNPM_VERSION="10.34.3"

log() {
  printf '\n\033[1;32m[rasoigo]\033[0m %s\n' "$1"
}

warn() {
  printf '\n\033[1;33m[rasoigo]\033[0m %s\n' "$1" >&2
}

fail() {
  printf '\n\033[1;31m[rasoigo]\033[0m %s\n' "$1" >&2
  exit 1
}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

detect_os() {
  case "$(uname -s)" in
    Darwin) OS="macos" ;;
    Linux)
      if grep -qi microsoft /proc/version 2>/dev/null; then
        OS="wsl"
      else
        OS="linux"
      fi
      ;;
    MINGW*|MSYS*|CYGWIN*) OS="windows-bash" ;;
    *) OS="unknown" ;;
  esac
  log "Detected operating system: $OS"
}

install_homebrew_if_needed() {
  if command_exists brew; then
    return
  fi

  warn "Homebrew is required to install missing macOS dependencies."
  /bin/bash -c \
    "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

  if [[ -x /opt/homebrew/bin/brew ]]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  elif [[ -x /usr/local/bin/brew ]]; then
    eval "$(/usr/local/bin/brew shellenv)"
  fi
}

install_macos_dependencies() {
  local packages=()
  command_exists git || packages+=("git")
  command_exists node || packages+=("node@22")

  install_homebrew_if_needed
  if ((${#packages[@]})); then
    log "Installing Homebrew packages: ${packages[*]}"
    brew install "${packages[@]}"
  fi
  if command_exists brew && brew list --versions node@22 >/dev/null 2>&1; then
    brew link --overwrite --force node@22 >/dev/null 2>&1 || true
  fi

  if ! command_exists docker; then
    log "Installing Docker Desktop with Homebrew."
    brew install --cask docker
  fi
}

install_linux_dependencies() {
  if command_exists apt-get; then
    log "Refreshing apt package metadata."
    sudo apt-get update

    sudo apt-get install -y ca-certificates curl git
    if ! command_exists node; then
      log "Installing Node.js 22."
      curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
      sudo apt-get install -y nodejs
    fi
    if ! command_exists docker; then
      log "Installing Docker Engine."
      sudo apt-get install -y docker.io
      sudo systemctl enable --now docker 2>/dev/null || true
    fi
  elif command_exists dnf; then
    sudo dnf install -y curl git nodejs docker
    sudo systemctl enable --now docker 2>/dev/null || true
  elif command_exists yum; then
    sudo yum install -y curl git nodejs docker
    sudo systemctl enable --now docker 2>/dev/null || true
  else
    fail "No supported Linux package manager found. Install Git, Node.js 22, and Docker, then rerun."
  fi
}

ensure_system_dependencies() {
  case "$OS" in
    macos)
      if ! command_exists curl; then
        fail "curl is required to bootstrap Homebrew on macOS."
      fi
      install_macos_dependencies
      ;;
    linux)
      install_linux_dependencies
      ;;
    wsl)
      if ! command_exists git || ! command_exists node; then
        install_linux_dependencies
      fi
      if ! command_exists docker; then
        fail "Docker is unavailable in WSL. Install Docker Desktop, enable WSL integration, start it, and rerun."
      fi
      ;;
    windows-bash)
      fail "Run this script from macOS, Linux, or WSL. On Windows, use WSL/Git Bash with Docker Desktop."
      ;;
    *)
      fail "Unsupported operating system: $(uname -s)"
      ;;
  esac

  command_exists git || fail "Git was not installed."
  command_exists node || fail "Node.js was not installed."

  node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (major < 20 || (major === 20 && minor < 9)) process.exit(1);
  ' || fail "Node.js 20.9+ is required. Install Node.js 22 and rerun."

  if ! command_exists docker; then
    fail "Docker is missing. Install Docker Desktop (macOS/WSL) or Docker Engine (Linux), then rerun."
  fi
}

ensure_docker_running() {
  if docker info >/dev/null 2>&1; then
    return
  fi

  if [[ "$OS" == "macos" && -d "/Applications/Docker.app" ]]; then
    log "Starting Docker Desktop."
    open -a Docker
  elif [[ "$OS" == "linux" ]] && command_exists systemctl; then
    sudo systemctl start docker 2>/dev/null || true
  fi

  log "Waiting for Docker to become ready..."
  for _ in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then
      return
    fi
    sleep 2
  done

  if [[ "$OS" == "linux" ]] && command_exists sudo; then
    warn "Your user may need Docker group access. Run: sudo usermod -aG docker \"$USER\""
  fi
  fail "Docker is installed but not ready. Start Docker Desktop/Engine, ensure your user has Docker access, and rerun."
}

ensure_package_manager() {
  if ! command_exists corepack; then
    log "Installing Corepack."
    if command_exists npm; then
      npm install --global corepack
    else
      fail "npm is unavailable. Reinstall Node.js 22 and rerun."
    fi
  fi

  corepack enable
  corepack prepare "pnpm@${PNPM_VERSION}" --activate
  pnpm --version
}

ensure_env_files() {
  cd "$ROOT_DIR"
  if [[ ! -f .env.local ]]; then
    cp .env.example .env.local
    log "Created .env.local from .env.example."
  fi
  if [[ ! -f supabase/functions/.env ]]; then
    cp supabase/functions/.env.example supabase/functions/.env
    log "Created supabase/functions/.env from its example."
  fi

  local secret
  secret="$(sed -n 's/^SEND_SMS_HOOK_SECRET=//p' supabase/functions/.env | head -n 1)"
  if [[ -z "$secret" || "$secret" != v1,whsec_* ]]; then
    log "Generating a local Send SMS hook secret."
    secret="$(
      node -e \
        "console.log('v1,whsec_' + require('crypto').randomBytes(32).toString('base64'))"
    )"
    if grep -q '^SEND_SMS_HOOK_SECRET=' supabase/functions/.env; then
      sed -i.bak "s|^SEND_SMS_HOOK_SECRET=.*|SEND_SMS_HOOK_SECRET=${secret}|" \
        supabase/functions/.env
      rm -f supabase/functions/.env.bak
    else
      printf 'SEND_SMS_HOOK_SECRET=%s\n' "$secret" >>supabase/functions/.env
    fi
  fi
  export SEND_SMS_HOOK_SECRET="$secret"
}

install_project_dependencies() {
  cd "$ROOT_DIR"
  if [[ ! -d node_modules ]]; then
    log "Installing project dependencies from pnpm-lock.yaml."
    pnpm deps:install
  else
    log "Project dependencies already exist."
  fi
}

start_supabase() {
  cd "$ROOT_DIR"
  log "Starting local Supabase."
  pnpm supabase:start >/dev/null

  local status_file
  status_file="$(mktemp)"
  pnpm exec supabase status -o json >"$status_file"

  node - "$status_file" <<'NODE'
const fs = require("fs");
const file = process.argv[2];
const status = JSON.parse(fs.readFileSync(file, "utf8"));
const envPath = ".env.local";
let contents = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const values = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY || status.PUBLISHABLE_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY || status.SECRET_KEY,
};
for (const [key, value] of Object.entries(values)) {
  if (!value) throw new Error(`Supabase status is missing ${key}`);
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  contents = pattern.test(contents)
    ? contents.replace(pattern, line)
    : `${contents.trimEnd()}\n${line}\n`;
}
const adminPhonesMatch = contents.match(/^ADMIN_PHONES=(.*)$/m);
const configuredAdminPhones = (adminPhonesMatch?.[1] ?? "")
  .trim()
  .replace(/^["']|["']$/g, "")
  .split(",")
  .map((phone) => phone.trim())
  .filter(Boolean);
if (!configuredAdminPhones.includes("+919028719200")) {
  configuredAdminPhones.push("+919028719200");
}
const adminPhonesLine = `ADMIN_PHONES=${configuredAdminPhones.join(",")}`;
const adminPhonesPattern = /^ADMIN_PHONES=.*$/m;
contents = adminPhonesPattern.test(contents)
  ? contents.replace(adminPhonesPattern, adminPhonesLine)
  : `${contents.trimEnd()}\n${adminPhonesLine}\n`;
fs.writeFileSync(envPath, contents.trimEnd() + "\n");
NODE
  rm -f "$status_file"

  log "Applying pending database migrations."
  pnpm db:migrate >/dev/null

  log "Ensuring local test accounts and booking data."
  pnpm exec node scripts/seed-local-test-data.mjs
}

detect_os
ensure_system_dependencies
ensure_docker_running
ensure_package_manager
ensure_env_files
install_project_dependencies
start_supabase

log "RasoiGo is starting at http://localhost:3000"
cd "$ROOT_DIR"
exec pnpm dev

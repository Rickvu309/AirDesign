set -euo pipefail

case "$(dpkg --print-architecture)" in
  arm64)
    server="postgresql-18_18.7-1.pgdg24.04+5_arm64.deb ae3a46fa3a70861d1e8229f59c7c847d410d2b1ea2cf7e7545b054ff8f685d42"
    client="libpq5_18.7-1.pgdg24.04+2_arm64.deb e353458aa40b7c3dfa70b907941213555b5956f4af0e2d043a6a7213f218729d"
    ring="liburing2_2.5-1build1_arm64.deb eb386221b1c7a1480c0abdbc8ddb989297a362e3768e4fb541df06757b37929d"
    ubuntu="http://ports.ubuntu.com/ubuntu-ports"
    ;;
  *)
    server="postgresql-18_18.7-1.pgdg24.04+5_amd64.deb 2cb84cff0a725659c598993990a27227cea22ab69219efaad9600bb01ef54ed3"
    client="libpq5_18.7-1.pgdg24.04+2_amd64.deb c982d16d81c3dacba5b85797af37c5e6b34a73e20ddbbf41a61098276db53a3d"
    ring="liburing2_2.5-1build1_amd64.deb c2aef62accee92a06263c3ad4ef46132c13e409b54296c44792a20491830a7b0"
    ubuntu="http://archive.ubuntu.com/ubuntu"
    ;;
esac

root="${PGSQL_ROOT:-$HOME/.local/pgsql-18}"
if [ -x "$root/usr/lib/postgresql/18/bin/postgres" ]; then
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
version="${server#postgresql-18_}"
version="${version%%-*}"

fetch() {
  local name=$1 file=$2
  shift 2
  for source in "$@"; do
    if curl -fsSL --retry 3 --retry-all-errors --connect-timeout 10 --max-time 120 -o "$work/$name" "$source/$file"; then
      return 0
    fi
    echo "$source did not serve $file, so the next one is tried" >&2
  done
  echo "no source served $file" >&2
  exit 1
}

checked() {
  echo "$1  $2" | sha256sum -c --quiet
}

mkdir -p "$root"
for entry in "$server" "$client"; do
  read -r file sum <<< "$entry"
  fetch "$file" "pool/main/p/postgresql-18/$file" https://apt.postgresql.org/pub/repos/apt https://apt-archive.postgresql.org/pub/repos/apt
  checked "$sum" "$work/$file"
  dpkg-deb -x "$work/$file" "$root"
done

read -r file sum <<< "$ring"
fetch liburing2.deb "pool/main/libu/liburing/$file" "$ubuntu" https://mirrors.kernel.org/ubuntu https://mirror.math.princeton.edu/pub/ubuntu
checked "$sum" "$work/liburing2.deb"
dpkg-deb -x "$work/liburing2.deb" "$root"

library="$(dirname "$(find "$root" -name 'libpq.so.5' | head -1)")"
installed="$(LD_LIBRARY_PATH="$library" "$root/usr/lib/postgresql/18/bin/postgres" --version)"
echo "$installed"
case "$installed" in
  *"PostgreSQL) $version "*) ;;
  *)
    echo "installed $installed, not the $version the server line names" >&2
    exit 1
    ;;
esac

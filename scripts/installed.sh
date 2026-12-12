#!/bin/bash
# Lists every declutter copy installed in the browsers on this Mac and fails unless each browser has at most one,
# and that one is not a dev copy. Run it at the end of any session that installed a test build (npm run safari,
# Load unpacked in Chrome, a Firefox temporary add-on). The agent Chrome (~/.chrome-agent) counts as its own browser.
set -u
fail=0

echo "Safari (pluginkit):"
safari=$(pluginkit -mAvvv -p com.apple.Safari.web-extension 2>/dev/null | grep -E "^ *[+-]? *com\.theanhgen\.declutter|Parent Bundle" | grep -A1 declutter | grep "Parent Bundle" | sed 's/.*= //' | sort -u)
n=$(printf '%s' "$safari" | grep -c . || true)
printf '%s\n' "$safari" | sed 's/^/  /'
[ "$n" -le 1 ] || { echo "  FAIL: $n Safari copies"; fail=1; }
case "$safari" in *"$HOME/Applications"*|*DerivedData*) echo "  FAIL: dev build registered with Safari"; fail=1;; esac
[ -e "$HOME/Applications/Declutter.app" ] && { echo "  FAIL: dev app still at ~/Applications/Declutter.app"; fail=1; }

for root in "$HOME/Library/Application Support/Google/Chrome" "$HOME/.chrome-agent"; do
  [ -d "$root" ] || continue
  for prof in "$root"/*/; do
    out=$(python3 - "$prof" <<'PY'
import json, sys, os
seen = {}
for f in ("Preferences", "Secure Preferences"):
    try: d = json.load(open(os.path.join(sys.argv[1], f)))
    except Exception: continue
    for k, v in d.get("extensions", {}).get("settings", {}).items():
        m = v.get("manifest") or {}
        if "declutter" in (m.get("name", "") + v.get("path", "")).lower():
            seen[k] = (m.get("version"), v.get("location"), v.get("path", ""))
for k, (ver, loc, p) in seen.items():
    print(f"{k} {ver} {'UNPACKED ' + p if loc == 4 else 'store'}")
PY
)
    [ -n "$out" ] || continue
    echo "Chrome $(basename "$root")/$(basename "$prof"):"
    printf '%s\n' "$out" | sed 's/^/  /'
    c=$(printf '%s\n' "$out" | grep -c .)
    [ "$c" -le 1 ] || { echo "  FAIL: $c copies"; fail=1; }
    printf '%s' "$out" | grep -q UNPACKED && { echo "  FAIL: unpacked dev copy"; fail=1; }
  done
done

for ej in "$HOME/Library/Application Support/Firefox/Profiles"/*/extensions.json; do
  [ -f "$ej" ] || continue
  out=$(python3 -c "import json,sys; [print(a['id'], a['version'], 'active' if a.get('active') else 'off') for a in json.load(open(sys.argv[1]))['addons'] if 'declutter' in (a.get('defaultLocale',{}).get('name','')+a['id']).lower()]" "$ej")
  [ -n "$out" ] || continue
  echo "Firefox $(basename "$(dirname "$ej")"):"; printf '%s\n' "$out" | sed 's/^/  /'
  [ "$(printf '%s\n' "$out" | grep -c active)" -le 1 ] || { echo "  FAIL: more than one active"; fail=1; }
done

[ $fail -eq 0 ] && echo "OK: one declutter per browser" || echo "Remove the extra copies above, then run this again."
exit $fail

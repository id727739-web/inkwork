#!/usr/bin/env bash
set -euo pipefail
umask 077

state=${INKWORK_ANDROID_STATE:-"${XDG_DATA_HOME:-$HOME/.local/share}/inkwork-android"}
sdk=${ANDROID_HOME:-"$HOME/Android/Sdk"}
image='system-images;android-34;google_apis;x86_64'
package='com.boardassist.universal.relay'
activity="$package/com.boardassist.universal.MainActivity"
export ANDROID_HOME="$sdk"
export ANDROID_AVD_HOME="$state/avd"
export ANDROID_USER_HOME="$state/android"
unset ADB_SERVER_SOCKET ANDROID_ADB_SERVER_ADDRESS ANDROID_ADB_SERVER_PORT
adb="$sdk/platform-tools/adb"
emulator="$sdk/emulator/emulator"
avdmanager="$sdk/cmdline-tools/latest/bin/avdmanager"

fail() { printf '%s\n' "$*" >&2; exit 1; }
valid_name() { [[ $1 =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]] || fail 'Use an Android name with 1 to 32 letters, digits, underscores or hyphens.'; }

usage() {
  cat <<'HELP'
phone-vm.sh init NAME EVEN_PORT
phone-vm.sh run NAME
phone-vm.sh install NAME PATH_TO_INKWORK_APK
phone-vm.sh archive OUTPUT.tar.gz INKWORK_BACKUP.sqlite
The Android SDK and emulator must already be installed. Archive requires stopped phones.
HELP
}

case ${1:-help} in
  help|-h|--help) usage; exit ;;
  init|run|install|archive) ;;
  *) usage >&2; exit 2 ;;
esac
[[ $state = /* && $sdk = /* ]] || fail 'Use absolute state and SDK paths.'
mkdir -p -- "$state/phones" "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME"

if [[ $1 == archive ]]; then
  [[ $# == 3 && -f $3 && $2 == *.tar.gz ]] || fail 'Give a new .tar.gz path and an Inkwork SQLite backup.'
  output=$(realpath -m -- "$2")
  [[ ! -e $output && ! -L $output ]] || fail 'Archive already exists.'
  [[ $output != "$state/"* ]] || fail 'Choose an archive destination outside the Android state folder.'
  [[ $(head -c 15 -- "$3") == 'SQLite format 3' ]] || fail 'Select an Inkwork SQLite file.'
  exec 8>"$state/registry.lock"
  flock --exclusive 8
  shopt -s nullglob
  for device in "$state"/phones/*; do
    [[ -d $device ]] || continue
    exec {phone_lock}>"$device/run.lock"
    flock --exclusive --nonblock "$phone_lock" || fail "Stop $(basename -- "$device") before archiving."
  done
  stage=$(mktemp -d --tmpdir="$(dirname -- "$output")" .inkwork-archive.XXXXXXXX)
  trap 'rm -f -- "$stage/inkwork-backup.sqlite" "$stage/archive.tar.gz" "$stage/android-image.txt"; rmdir -- "$stage"' EXIT
  cp -- "$3" "$stage/inkwork-backup.sqlite"
  printf '%s\n' "$image" > "$stage/android-image.txt"
  tar -czf "$stage/archive.tar.gz" --exclude='run.lock' --exclude='*.lock' --exclude='*.lock.*' \
    -C "$state" phones avd -C "$stage" inkwork-backup.sqlite android-image.txt
  ln -- "$stage/archive.tar.gz" "$output" || fail 'Archive already exists or could not be published.'
  printf 'Saved %s\n' "$output"
  exit
fi

[[ $# -ge 2 ]] || fail 'Give the phone name.'
name=$2
valid_name "$name"
device="$state/phones/$name"

if [[ $1 == init ]]; then
  [[ $# == 3 && $3 =~ ^[0-9]{4}$ ]] || fail 'Give an even emulator console port between 5554 and 5682.'
  (( 10#$3 >= 5554 && 10#$3 <= 5682 && 10#$3 % 2 == 0 )) || fail 'Choose an even port between 5554 and 5682.'
  [[ -x $avdmanager && -x $emulator && -x $adb ]] || fail 'Install Android SDK command-line tools, platform-tools, and emulator.'
  [[ -d $sdk/system-images/android-34/google_apis/x86_64 ]] || fail "Install SDK image $image."
  exec 8>"$state/registry.lock"
  flock --exclusive 8
  [[ ! -e $device && ! -e $ANDROID_AVD_HOME/$name.ini ]] || fail 'This Android instance already exists.'
  shopt -s nullglob
  for port_file in "$state"/phones/*/port; do
    [[ $(<"$port_file") != "$3" ]] || fail 'Choose a different port for this phone.'
  done
  mkdir -- "$device"
  printf 'no\n' | "$avdmanager" create avd --name "$name" --package "$image"
  printf '%s\n' "$3" > "$device/port"
  printf 'Created %s on port %s\n' "$name" "$3"
  exit
fi

[[ -f $device/port && -f $ANDROID_AVD_HOME/$name.ini ]] || fail 'Initialize this phone first.'
port=$(<"$device/port")
[[ $port =~ ^[0-9]{4}$ ]] && (( 10#$port >= 5554 && 10#$port <= 5682 && 10#$port % 2 == 0 )) || fail 'Invalid persisted emulator port.'
serial="emulator-$port"

if [[ $1 == run ]]; then
  [[ $# == 2 && -x $emulator && -r /dev/kvm && -w /dev/kvm ]] || fail 'This account needs Android Emulator and read/write access to /dev/kvm.'
  exec 9>"$device/run.lock"
  flock --exclusive --nonblock 9 || fail 'This Android instance is already running.'
  exec "$emulator" -avd "$name" -port "$port" -no-window -no-snapshot-load -no-boot-anim -gpu swiftshader_indirect
fi

[[ $# == 3 && -f $3 && -x $adb ]] || fail 'Give the local Inkwork APK path.'
timeout 120 "$adb" -s "$serial" wait-for-device
for (( attempt = 0; attempt < 120; attempt++ )); do
  [[ $("$adb" -s "$serial" shell getprop sys.boot_completed | tr -d '\r') == 1 ]] && break
  sleep 1
done
(( attempt < 120 )) || fail 'Android did not finish booting.'
"$adb" -s "$serial" install -r "$(realpath -- "$3")"
"$adb" -s "$serial" shell am start -W -n "$activity"

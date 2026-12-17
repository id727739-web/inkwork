# Claude-ready Android VM

Run this on an owner-controlled Linux x86-64 VM with working KVM and outbound HTTPS. The Android emulator supplies the phones. Claude is a selectable Freefall model and uses the API key entered by the operator. Choose distinct Android console ports for each persistent emulator.

Install Google's Android SDK command-line tools under `$HOME/Android/Sdk/cmdline-tools/latest`. Using that SDK's `sdkmanager`, install `platform-tools`, `emulator`, and `system-images;android-34;google_apis;x86_64`. Accept the SDK licenses directly. Set `ANDROID_HOME` if you use another SDK location. Verify the VM can access `/dev/kvm`.

```sh
install -D -m 755 phone-vm.sh "$HOME/.local/bin/inkwork-phone-vm"
install -D -m 644 inkwork-phone@.service "$HOME/.config/systemd/user/inkwork-phone@.service"
"$HOME/.local/bin/inkwork-phone-vm" init office 5554
"$HOME/.local/bin/inkwork-phone-vm" init second 5556
systemctl --user daemon-reload
systemctl --user enable --now inkwork-phone@office inkwork-phone@second
"$HOME/.local/bin/inkwork-phone-vm" install office ./InkworkPhoneRelay.apk
"$HOME/.local/bin/inkwork-phone-vm" install second ./InkworkPhoneRelay.apk
```

Enable user lingering for the VM operator if the instances should start when the VM boots before anyone logs in. Keep emulator and ADB ports private. For manual Android screen control, use your provider's private display or run scrcpy over a private SSH connection. No public Android control endpoint is needed. The phone app pairs with Inkwork through HTTPS using a separate one-time link or code for each instance.

On the controller, open Inkwork Freefall and pair each emulator. Select the destination before starting live voice. Choose Claude under **AI model and screen context** if you want model-assisted interpretation of phone commands. On the host, the per-instance data remains in `${XDG_DATA_HOME:-$HOME/.local/share}/inkwork-android/avd` across Android restarts.

**Download all data** in Freefall produces the Inkwork SQLite backup. To include the entire Android disks in the same private file, stop both emulators, copy the SQLite file to the VM over your private connection, then run:

```sh
systemctl --user stop inkwork-phone@office inkwork-phone@second
"$HOME/.local/bin/inkwork-phone-vm" archive ./inkwork-and-android.tar.gz ./inkwork-backup.sqlite
systemctl --user start inkwork-phone@office inkwork-phone@second
```

The archive includes Android app data and sign-ins. Keep it private. Recover it into a separate directory for inspection and use the matching SDK image. The AVD `.ini` files contain absolute paths, so rehome them to the new VM's AVD directory before booting a recovered copy.

# WeTube changelog

## 2.0.16 · 2026-12-23

### Changed

- Harden native update transfers with HTTPS host validation, size and time limits, and APK identity, signature, architecture and version checks before installer handoff.
- Reduce redundant DeArrow shelf scans during unrelated player overlays.

### Fixed

- Preserve the native architecture bridge together with the backup picker patch.

Verified on NVIDIA Shield TV Pro with Android 9. Initial 32-bit KPN DIW7022 installation and operation were reported by the owner; full feature testing remains ongoing. ARMv7 remains beta. The native updater handoff requires a subsequent eligible version for end-to-end testing.

## 2.0.15

- Improve Super Thanks and Ask AI visibility controls where YouTube provides the buttons.
- Open the optional WeTube Speed and Mini Player controls from Playback Settings. Turning off WeTube Speed preserves YouTube's native Speed control where available.
- Keep the in-app Mini Player on NVIDIA Shield devices running Android 9 or earlier, where native PiP can lose the video surface.
- Preserve the existing settings backup format and support signed in-place upgrades.
- ARM64 is stable. ARMv7 remains beta and uses a separate update channel.

## 2.0.14 · 2026-12-10

Changes since 2.0.11.

### Added

- **Save backup to Downloads** saves local JSON directly from WeTube. Android 9 may ask for storage permission on first use.
- **Restore from Downloads** lists WeTube backups with D-pad selection and a Cancel-first restore confirmation.
- **Import with a file manager** opens a compatible installed picker for backups stored elsewhere.

### Changed

- Backup filenames include the device’s local date and time. Direct Downloads exports use a unique suffix.
- The system picker is still available when choosing another export or import location. The existing JSON format and validation continue to support older backups.

### Fixed

- Limit the optional automatic-caption guard to playback startup so manual subtitle choices stay available during playback.

- TV remote export and restore within Downloads work without navigating the system Files picker on the Shield.

### Removed

- Disabled Android debug and shell profiling flags for the distributed APK and removed a playback-context debug log.

## 2.0.11

Changes since the previous stable release, 2.0.4. The signed ARM64 APK was tested on NVIDIA Shield TV Pro with Android 9.

### Added

- Add local JSON Backup & Restore with validation and a remote-friendly confirmation screen. Backups exclude YouTube account and session data.
- Add an optional OLED black theme that keeps the original dark color on idle menu and Search controls.
- Add original-audio and original-title preferences when reliable metadata is available. DeArrow still takes priority for titles.
- Add local channel blocking, a blocked-channel management screen, and a Watch Later sidebar shortcut.
- Add voluntary Monero support and a dedicated WeTube icon in Android TV Settings.

### Changed

- Open Watch Later through the native TV sidebar. Returning to Home can refresh recommendations.
- Move Support WeTube to the top of both settings menus.

### Fixed

- Route **Don’t recommend channel** through YouTube’s native confirmation dialog. Verified with the physical remote on the Shield.
- Shorten the Backup & Restore confirmation text to fit the TV overlay.
- Replace the old branding on the welcome-message control.

### Known limitations

- Android Files on the tested Shield required pointer input to activate Save during backup export.
- The auto-generated captions toggle persists across restarts. Playback verification is still open.

## 2.0.10 · Review candidate

### Added

- Export and restore a versioned JSON file from **WeTube Settings → Backup & Restore**. WeTube validates imports before asking for confirmation. Backups exclude YouTube account and session data. The Shield’s Android Files picker may require pointer input for Save.

### Changed

- Open the sidebar Watch Later entry through YouTube TV’s top-level guide and keep using the signed-in account’s playlist. Back from the video list returns to the Watch Later sidebar row in the Shield diagnostic. Home scroll and recommendation retention remain under test.

## 2.0.8 · In development

### Added

- Add an optional Watch Later sidebar shortcut with a clock icon and local channel blocklist management. Filtering uses the canonical channel ID. Cards with no verifiable channel identity may remain visible.
- Add independent original audio and original title preferences. When automatic title translations are disabled, DeArrow still takes priority. WeTube falls back to original metadata from YouTube, then the standard TV title. Restricted videos can lack public original-title metadata. The audio setting uses the original track when the TV player identifies one.
- Add an opt-in control to suppress auto-generated captions.
- Add the optional OLED black theme in User Interface Settings.
- Add dedicated WeTube branding for the Android application icon.

### Changed

- Provide direct access to Support WeTube from the top of both settings menus.

### Fixed

- Restore YouTube’s **Not interested** and **Don’t recommend channel** actions alongside WeTube’s local blocking action when YouTube provides the native feedback options.
- Show WeTube branding in the welcome-message control.

## 2.0.5

### Added

- Added **Support WeTube** in WeTube Settings for optional Monero donations. The app displays the Monero logo and an offline payment QR code when you open the section. All features remain free.

[Monero artwork license notice](./licenses/monero-gui.txt)

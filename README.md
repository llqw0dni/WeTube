<p align="center"><img src="./assets/wetube-mark.svg" width="112" alt="WeTube logo"></p>
<h1 align="center">WeTube</h1>
<p align="center"><strong>YouTube on your terms.</strong></p>
<p align="center"><a href="https://llqw0dni.github.io/WeTube/">Website</a> · <a href="https://github.com/llqw0dni/WeTube/releases/latest/download/WeTube-arm64.apk">Download APK</a> · <a href="./CHANGELOG.md">Changelog</a> · <a href="./ROADMAP.md">Roadmap</a> · <a href="https://github.com/llqw0dni/WeTube/issues">Issues</a></p>

WeTube is an independently developed, community-oriented Android TV project based on TizenTube Cobalt. It aims to bring uninterrupted viewing, advanced customization, content controls, privacy and quality-of-life improvements to the familiar YouTube TV interface.

I started WeTube so my family could use the familiar YouTube TV interface on compatible Android TV boxes from our TV provider where I can install apps via ADB.

WeTube is free and developed independently of YouTube. For a comparison of the interface approaches taken by WeTube, SmartTube and TizenTube Cobalt, see the [website FAQ](https://llqw0dni.github.io/WeTube/#faq).

WeTube 2.0.16 improves native update handling and reduces redundant DeArrow shelf scans. ARM64 is stable and ARMv7 remains beta.

## Download

| Build | Use it when Android reports | Downloads |
| --- | --- | --- |
| **ARM64 — Stable** | `arm64-v8a` | [APK](https://github.com/llqw0dni/WeTube/releases/latest/download/WeTube-arm64.apk) · [SHA-256](https://github.com/llqw0dni/WeTube/releases/latest/download/SHA256SUMS.txt) |
| **ARMv7 — Beta 1** | `armeabi-v7a` without `arm64-v8a` | [APK](https://github.com/llqw0dni/WeTube/releases/download/v2.0.16-armv7-beta.1/WeTube-armv7.apk) · [SHA-256](https://github.com/llqw0dni/WeTube/releases/download/v2.0.16-armv7-beta.1/SHA256SUMS.txt) · [Beta notes](https://github.com/llqw0dni/WeTube/releases/tag/v2.0.16-armv7-beta.1) |

On a computer with authorized ADB access to your TV, run `adb shell getprop ro.product.cpu.abilist` to see the ABIs Android can run. Choose ARM64 Stable if both ARM ABIs are listed. Both packages require Android 7.0 (API 24) or later. Initial owner testing confirmed installation and basic operation on the KPN TV+ Box (Sagemcom DIW7022) with 32-bit Android 14. Broader feature testing and other KPN models remain open. ARMv7 has a separate beta update channel for newer base versions. Same-version beta updates require manual installation.

Use your TV’s sideloading flow, or run `adb install -r WeTube-arm64.apk` or `adb install -r WeTube-armv7.apk` for the selected build. Downloader code [`3577273`](https://aftv.news/3577273) serves ARM64 Stable. See [APK verification](./SECURITY.md) for signing information and [privacy documentation](./PRIVACY.md) for what WeTube stores and sends.

## Features

Open **WeTube Settings** in the YouTube TV settings menu.

| Area | Features |
| --- | --- |
| Ads | Toggle ad blocking. |
| SponsorBlock | Automatic or manual segment skipping, per-category controls, skip notifications, highlights, and a whole-video Exclusive Access label. Timed categories cover sponsors, self-promotion, interaction reminders, intros and intermissions, outros and credits, previews and recaps, filler, and off-topic music. |
| DeArrow | Community titles and thumbnails on supported video cards in Home, Search, channel shelves, and the player's Up next shelf. Toggle thumbnails separately or show the red crossed-out DeArrow badge when a video has no available branding. Starting in 2.0.4, the badge sits in the top-right corner. |
| Playback | Preferred video quality and codec, playback speed with configurable increments, a stutter workaround, previous and next buttons, mini player, picture-in-picture where supported, and optional automatic frame-rate matching with a configurable pause on compatible Android 11 and newer devices. Player settings also control related videos, end-screen cards, and the Super Thanks and Ask buttons where available. |
| Video tools | Chapter navigation when available, a playback queue, and QR-code sharing. Long-press a video card for actions such as playing, queuing, saving to a playlist or Watch Later, opening the channel, and adjusting recommendations where those actions are available. |
| Backup & Restore | Export and restore versioned local JSON backups for WeTube settings. Save timestamped backups directly to Downloads and restore them with the TV remote. The system picker is available for other locations. Backups exclude account and session data. |
| Appearance and support | Optional OLED black theme, TV-focused menus, and an optional Support WeTube page with a locally generated Monero QR code. |
| Subtitles | Suppress automatically selected generated captions at playback startup, keep manual subtitle selection, remember caption styling, and expose more subtitle languages. |
| Original audio and titles | Prefer the original audio track and title when reliable metadata is available. Manual audio choices take precedence after playback starts. DeArrow takes priority over an original title when it supplies a replacement. |
| Channel blocking | Block channels locally and manage them in WeTube Settings. Filter video cards where the channel ID can be identified. YouTube’s recommendation feedback remains a separate action. |
| Sidebar and startup | Open the signed-in account’s Watch Later playlist from the configurable sidebar shortcut. Pin channels with their avatars, reorder or hide sidebar items, hide sidebar channels, sort subscriptions alphabetically, choose the startup page, and optionally reload Home on startup. Reopen an older pinned channel to refresh its avatar. |
| TV interface | Hide watched videos on selected pages with a configurable threshold. Control Shorts, video previews, thumbnail quality and focus sizing, layout fixes, the clock, screen dimming, the screen-off playback action, viewing prompts, the paid promotion overlay, profile selection, and welcome or guest sign-in reminders. |
| App updates | Manually check for a new WeTube version or enable startup checks. The Android updater selects the appropriate ARM64 stable or ARMv7 beta channel, with native package and signature checks before installation. |


## WeTube on Android TV

![WeTube Settings in the native YouTube TV interface, showing Ad Block, SponsorBlock, DeArrow and Blocked Channels](./assets/wetube-settings-android-tv.jpg)

[**Try the interactive DeArrow comparison**](https://llqw0dni.github.io/WeTube/#dearrow-comparison) · [See the full screenshot showcase](https://llqw0dni.github.io/WeTube/#screenshots)

| DeArrow off | DeArrow on |
| :---: | :---: |
| ![Three YouTube TV cards with original titles and thumbnails](./assets/showcase/search-dearrow-off.webp) | ![The same three cards with community titles and thumbnails](./assets/showcase/search-dearrow-on.webp) |

The crossed-out DeArrow logo means no replacement is available for that video. [See the badge on an actual WeTube card](https://llqw0dni.github.io/WeTube/#dearrow-unavailable).

## Compatibility notes

On NVIDIA Shield devices running Android 9 or earlier, use the internal
Mini Player from Playback Settings. Native Android picture-in-picture is
disabled on these devices because it can enter a pinned window without
displaying video.

ARM64 is the stable channel. ARMv7 is a separate beta channel for Android
7.0 or later with `armeabi-v7a`. A community tester confirmed the prior
2.0.14 ARMv7 beta on a device with ABI list `armeabi-v7a,armeabi`.
Initial owner testing on the KPN DIW7022 with 32-bit Android 14 confirmed successful installation and basic operation. Full feature testing remains ongoing. Install the 2.0.16 ARMv7 beta manually over 2.0.14.
Starting with 2.0.15, ARMv7 update checks use the beta channel.
[Community device report](https://github.com/llqw0dni/WeTube/issues/1#issuecomment-7651014895)


Automatic frame-rate switching requires **Android 11 or newer** and compatible display hardware. Android 9 Shield verification covers playback and manual quality selection. Video branding, original-language choices and channel filtering depend on available metadata and supported shelves.

## Roadmap and contributions

See the [public roadmap](./ROADMAP.md) for priorities beyond the current release. Share feature requests and bug reports in [GitHub Issues](https://github.com/llqw0dni/WeTube/issues). Include your WeTube version, TV model, Android version and the steps to reproduce the issue. Please remove any account details from logs and screenshots.

See the [contribution guide](./CONTRIBUTING.md) for reproducible reports and pull requests.

## Source and credits

- WeTube builds on [TizenTube Cobalt](https://github.com/reisxd/TizenTubeCobalt) and [TizenTube](https://github.com/reisxd/TizenTube) by Reis Can (reisxd) and their contributors. The WeTube fork is maintained by [@llqw0dni](https://github.com/llqw0dni).
- The Android client uses [Cobalt](https://github.com/youtube/cobalt) and Chromium. [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/) supply community-contributed segment and branding data.
- The crossed-out badge uses the [DeArrow logo](https://dearrow.ajay.app/logo.svg), based on Twemoji by Twitter, Inc. and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). WeTube adds a slash and red background.
- The WeTube modifications are distributed under the [GNU General Public License, version 3](./LICENSE). The app includes upstream attribution and the license in **About and Licenses**.

See the [Android TV build and signing guide](https://github.com/llqw0dni/WeTube/blob/build/wetube/android/README.md) for the corresponding source and pinned Cobalt revision. The [Tizen installation guide](https://github.com/llqw0dni/WeTube/blob/build/wetube/docs/README.md) covers the separate standalone Samsung TV build.

The active source is on the [build/wetube branch](https://github.com/llqw0dni/WeTube/tree/build/wetube).

# CE streaming regression on iPadOS 17

Use the Electron Community Edition host on Windows, macOS or Linux. Use an iPad on the same trusted Wi-Fi network. No Deskreen account is needed.

1. Start CE and scan its new QR code with Safari. Confirm that the viewer shows no shared content until the host approves sharing.
2. Share a window with a continuously moving seconds counter and scrolling text. Resize the window and move another window in front. Check that only the selected window appears. Watch it for at least 60 seconds. Check that the counter keeps advancing past 15 seconds and the image stays close to the host.
3. Pause for 10 seconds. The image should stay still. Press Play and check that the viewer jumps to the live counter without replaying the pause.
4. Enter and exit fullscreen twice, then switch away from Safari for five seconds and return. Check that motion resumes within six seconds without reloading.
5. Leave the shared window static for 15 seconds. Scroll again and check that motion is visible immediately. Change quality to 60% and back to 100% while scrolling.
6. Close the shared window. Check that no other application or desktop appears. Stop sharing on the host. Restart CE and repeat steps 1 through 5 with an entire screen and a fresh QR code. On Windows include a display at 150% scaling. Record the `[CE stream]` lines from `npm run start` for both sources.
7. Repeat with Safari requesting the desktop website and, if available, Chrome on the iPad. Check a current desktop browser separately for normal video playback.

Record the device model, OS, browser, host OS, source size, time of any stall, and whether the viewer resumed on its own. For a frame-rate comparison, use the same host, iPad, Wi-Fi and moving source for both builds. Count distinct updates on the iPad over the same interval. Check that fine text stays readable at 100% quality. The legacy profile targets up to 30 fps at 1920 × 1080.

Stop sharing and close the test viewer when finished. The automated CE tests run with `node --test tests/*.test.mjs` after `npm run build`.

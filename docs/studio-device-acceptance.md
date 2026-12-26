# Two-player release acceptance

Use two dedicated test accounts with no active room. Completing a hosted match can change account history, XP and rank. Keep passwords, cookies, account IDs and room codes out of reports. Record the build commit, device, OS, browser version, install mode and result for each run.

## Browser acceptance

With Playwright, Chromium and WebKit installed locally, run `node scripts/check-two-accounts.cjs --hosted` in an interactive terminal. Sign in separately in each fresh window, then confirm the test in the terminal. The runner uses public choices. It checks matching questions, three distinct rounds, a host reload and resume, score agreement and both final histories. It never reads saved credentials or writes a browser profile. This is a hosted browser check only when executed against the live service with both accounts signed in.

## Physical acceptance

1. Use a real iPhone with Safari and a real Android phone with Chrome. Run once in each browser and again in installed mode after adding the app to the home screen. Use different test accounts.
2. Open [the filtered Studio](https://amerfangame.lovable.app/practice/studio.html?mode=darts&sources=2). Increase text size, rotate to landscape, open Change and select Football. Check that the filter stays active, every visible pack names both sources, the keyboard can be dismissed and no action is clipped.
3. Choose FIFA World Cup 2006. Play five questions in Quiz Darts and switch to Flash Round in the same browser. Confirm the unseen count drops by five. Enable airplane mode after offline readiness and reload practice. Check that offline play still works and online entry is disabled.
4. Restore connectivity. Open [the live room](https://amerfangame.lovable.app/arcade/rooms?circuit=sprint&pack=454). Create on one phone and join on the other. Use separate networks. Confirm both see the same first question. Answer once, then background and reopen the host during round two. Resume from the lobby if necessary.
5. Complete three rounds. Compare both scoreboards and all three solutions. Check the reward summary and refresh to confirm that XP is applied at most once. Reverse host and guest, repeat with Quiz Darts, and check that completed questions are avoided while fresh ones remain.
6. Report failures by mode and round with redacted screenshots. An emulator, responsive browser viewport or synthetic login does not count as a physical or hosted pass.

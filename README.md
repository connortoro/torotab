<img src="assets/icon.svg" width="64" height="64" alt="torotab">

# torotab

Created in [T3 Code](https://t3.codes).

## Playing along with YouTube

Search for **Ode to Joy (Two Octaves)** in the Blob library. The YouTube icon marks linked tabs. Press **Play** to follow [Guitar Lessons for Beginners’ performance](https://www.youtube.com/watch?v=jW8ug89FRy8). Collapsing the video keeps playback in sync. The repeat button loops the whole score.

Tabs without a video use synthesized instruments. **Add YouTube** is available on saved tabs without a video. A newly attached URL starts at its shared timestamp and follows the written tempo. Detailed timing maps are stored with the tab in the library.

Each optional entry in a tab record’s `videos` array contains a YouTube ID and ordered `{ beat, seconds }` points. Beats are absolute quarter notes. Seconds are absolute video times at normal speed. Between points the engine scales written tempo changes to fit the performance. Beyond the final point it follows the written tempo. If YouTube is unavailable, the tab’s instruments use the saved timing map.

`npm test` checks the GP5 and measured timestamps in `scripts/fixtures` without contacting YouTube or Blob.

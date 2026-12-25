# Contributing

Bug reports, fixes and setups for other systems are welcome. For a larger change to the card, open an issue first so that we can agree on it before you write the code.

## Change the card

The card is one file, `computer-card.js`, without a build step or dependencies.

1. Edit `computer-card.js`.
2. Open `test.html` in a browser. It shows the card with invented values at three phone and desktop widths, and the first line must say `ALL CHECKS PASSED`. Add `?dark` to the address for dark mode.
3. Add a check to `test.html` when you change what the card does.
4. Try the card in Home Assistant, because `test.html` has placeholders for the charts. Copy the file to `/config/www/` and add `/local/computer-card.js?v=1` as a dashboard resource. Raise the number after each change, or the browser keeps the old file.

The card uses the `history-graph` card of Home Assistant for its charts. Please keep it that way, so that axes, tooltips and themes keep working without code here.

## Add or change a computer setup

The files for each system are in `agents/`. A setup for another system needs a tool that Home Assistant can read, and a section in the README. In the pull request, name the system and the version that you tested.

Setups must not open more than they need. Say in the README when a tool has no login.

## Send a pull request

Keep one topic in each pull request. Never include passwords, tokens or private addresses, also not in screenshots. The checks on GitHub run the same `test.html`.

Your contribution is published under the [MIT License](LICENSE).

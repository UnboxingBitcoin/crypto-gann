# Crypto Gann chart: UI checklist

Every UI problem raised so far, the rule that fixes it, and what to check before publishing.
Check on three sizes each time: phone (390x844 and 411x860), iPad (820x1180 and 1180x820), desktop (1440x900).
Last updated: 13 Dec 2026 (PR 16).

## Rules

### Layout and toolbars
1. **Timeframes and tools sit at the bottom of the chart**, not above it (raised Dec 13). Row 1: favourite timeframes, the wheel, Cubes. Row 2: chart type, Indicators, Reset, Auto, Log, Invert.
   - Check: nothing wraps or spills past the card edge at 360, 390 and 430 px wide.
2. **The timeframe strip scrolls sideways on phones and its edges fade**, so a cut-off item reads as "more this way", not as broken.
3. **Timeframe wheel is centred on phones**, loops (smallest comes after biggest and back), and sits at the left of the bar on desktop.
4. **Every tap target is at least 26 px**, 36 px or more for anything used often.

### Chart view
5. **The view stays put when changing timeframe or toggling Cubes** (raised Dec 13). Reset brings back the default zoom, fitted prices and the latest bar.
6. **Empty space right of the latest candle is 14 bars** on every timeframe (raised twice: 4x was too much).
7. **Log and Invert apply to the price panel only.** New indicator panels are forced to Normal and not inverted. (Log was leaking into RSI and squashing it into a thin strip.)
8. **Range indicators like RSI fill their panel 0 to 100**, with 3% margin top and bottom and the 30 to 70 zone shaded. Panels are 180 px on phones and 200 px on bigger screens.
9. **Gann Cubes & Squares lines are thin and solid:** primary 40%, secondary light cyan 30%, tertiary 20%. Line thickness and opacity are settings.
10. **Log mode never blanks the chart** (it did on 15m and with Cubes, from a stretched price column).
11. **Every indicator line has its own thickness** (1 to 4 px). EMA and SMA each hold 8 lines that switch on and off one by one.

### Sheets and the keyboard
12. **A sheet never hides behind the on-screen keyboard** (raised Dec 13: the indicator search was covered). Sheets size themselves to the visible part of the screen (visualViewport), and a focused field scrolls into view. The page also asks Android to shrink the layout when the keyboard opens (interactive-widget=resizes-content).
   - **Do not rely on the browser reporting the keyboard** (raised again Dec 13, after PR 14). Some Android browsers and app wrappers (the APK's WebView) never report it. So on any touch screen, the moment a text field in a sheet gets focus, the sheet moves to the top of the screen and stays within the top half. It goes back down once the field loses focus.
   - Check: indicator search, indicator settings number fields, the custom interval number field, the drawing text box. With the keyboard up, the field and the list under it stay visible. Test both with the keyboard reported and with it not reported.
13. **Toasts never cover a sheet's rows.** While a sheet is open, toasts show at the top of the screen.
14. **Sheets slide up from the bottom on phones and centre on screens 700 px and wider**, and never run taller than the visible screen.
15. **A sheet closes from a tap outside only when the finger also went down outside it.** A sheet that moves under the finger (keyboard opening, layout change) must never close itself.

### Feedback while swiping
16. **The wheel shows a big rolling timeframe list over the chart while you swipe**, which follows your finger and fades out when you let go. Size (raised Dec 13, 20% smaller than first built): selected row 32 px, other rows 24 px, row spacing 42 px, highlight band 120x45 px.
17. **Haptic tick on each wheel step.** Android: vibration. iPhone: works on iOS 18 or later in Safari, mainly when the finger lands or lifts, because iPhone only allows it on a real tap. iPad: no web haptics at all, because iPads have no vibration motor.

## Check before every publish
- [ ] Phone, iPad portrait, iPad landscape and desktop screenshots of: chart, indicator list, indicator list with keyboard, indicator settings, intervals, drawing tools, full screen.
- [ ] No sideways scrolling of the page or inside any sheet.
- [ ] No button or field off the screen edge.
- [ ] Every text field stays above the keyboard, also when the browser does not report the keyboard.
- [ ] Tapping a field in a sheet never closes the sheet.
- [ ] RSI reads 0 to 100 in Normal and Log mode and in full screen.
- [ ] Timeframe change and Cubes toggle keep the view.
- [ ] Wheel: swipe up and down, tap top and bottom, loop at both ends, rolling list shows and fades.
- [ ] No errors in the browser console.
- [ ] chart.js?v and style.css?v bumped in index.html, so phones load the new files (the site can be cached for up to 10 minutes after publishing).

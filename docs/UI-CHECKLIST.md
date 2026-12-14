# Crypto Gann chart: UI checklist

Every UI problem raised so far, the rule that fixes it, and what to check before publishing.
Check on three sizes each time: phone (390x844 and 411x860), iPad (820x1180 and 1180x820), desktop (1440x900).
Last updated: 13 Dec 2026 (PR 17: TradingView-style bottom bar, plus everything carried over from India Gann).

## Rules

### Layout and toolbars
1. **The bottom bar is two rounded pills, like TradingView's iPhone app** (raised Dec 13 with two TradingView screenshots; replaces the two rows of PR 5 to PR 16). Left pill: coin badge, coin wheel, timeframe wheel. Right pill: pencil (drawing tools), indicators (with a count badge), ••• (more). There is no horizontal timeframe strip. The wheels show the item in use, with the item above and below faint (as on India Gann), and no highlight behind them; the big rolling list shows over the chart while you swipe. Chart type, Cubes settings, undo, redo and the full lists live in the ••• sheet.
   - Check: both pills fit on one row with nothing spilling past the card edge at 360, 390 and 430 px wide, and long coin names don't push the timeframe out.
2. **No bar above the chart** (Dec 13 night: the user wanted its room for the chart). The legend's first line reads "BTCUSDT · 1D · Binance · Funding 1Y x%"; tapping the funding opens every exchange. Cubes ◆ and full screen sit next to Auto, Log and Invert at the bottom right of the chart. Reset chart is in •••. The coin badge in the left pill opens the watchlists. (Before: a ticker row at the top with price, funding, ☆, live dot, ◆, ↺ and full screen.)
3. **Both wheels loop** (last comes before first and back), **swipe up or down to step, and a plain tap opens the full list** (coin wheel: watchlists; timeframe wheel: all timeframes, favourites and adding a custom interval). A custom interval you add goes straight onto the timeframe wheel. The tap opens on the click, not on finger-up, so the same tap can't land on the sheet that opens.
4. **Every tap target is at least 26 px**, 36 px or more for anything used often.
4a. **Auto, Log and Invert sit on the chart itself, bottom right** (raised Dec 13: "I need these 3 buttons right on the main page"), and also stay in the ••• sheet. The one in use is blue. On phones and tablets in full screen the row moves to the very bottom, under the pills (Dec 14).
4b. **On Auto the candles keep space above and below**: about a fifth of the height empty on top, and a gap above the volume bars.
4c. **The Chart tab has no site header**, so the chart gets the room. The bottom menu is flat, full width, icon over label, with the open tab's icon in a dark tile. A Watchlist tab sits next to Chart: the selected list with price and 24h change, list chips, Edit lists, + Add coins, Refresh; tapping a coin opens its chart.
4d. **The timeframe wheel moves slower than the finger on phones**: 20% slower on Android, 40% slower on iPhone and iPad (raised Dec 13: too fast). The coin wheel is unchanged.
4f. **Full screen leaves no empty strip under the pills** (raised Dec 13 with an iPhone screenshot: about 40 pt was empty). The card has no bottom padding in full screen; the bar keeps only the safe area minus 16 px, at least 6 px.
4g. **A watchlist button (list icon) opens the watchlists from the right pill**, first before the pencil, like TradingView. To make room, phones under 441 px use 34 px buttons and a narrower coin wheel, and under 371 px the coin badge in the left pill is hidden (the ticker at the top still shows the coin).
4e. **Zoom (pinch and mouse wheel) and dragging the price column are 40% faster** than the chart library's own speed (raised Dec 13: too slow). Done with two small changes in vendor/lightweight-charts.standalone.production.js, driven by `self.__lwcZoom` and `self.__lwcScale` at the top of chart.js. Keep those two changes if the library is ever updated.

### Coins and watchlists
18. **Several named watchlists of Binance USDT coins.** Create, rename, delete (asks once), add from a search (by symbol or name), remove, move up. The coin wheel steps through the selected list; the coin in use joins the wheel even when it isn't in the list.
19. **Everything follows the coin in use:** candles, live feed, 24h change, legend, ticker, page title. Prices of small coins get more decimals (0.3472, 0.000012) instead of showing 0.00.
20. **Drawings are kept per coin**, and undo history starts fresh on each coin.

### Undo and redo
21. **Undo and redo cover indicators (add, remove, settings), drawings, chart type, Log and Invert.** Timeframe and coin changes are not undo steps. While the drawing tools are open, a round undo button sits under the tool column (redo appears beside it once there is something to redo); undo and redo are also in the ••• sheet. They grey out when there is nothing to undo or redo. The bar for a selected drawing sits above the undo button, never on top of it.

### Chart view
5. **The view stays put when changing timeframe or toggling Cubes** (raised Dec 13). Reset brings back the default zoom, fitted prices and the latest bar.
6. **Empty space right of the latest candle is 14 bars** on every timeframe (raised twice: 4x was too much).
7. **Log applies to the price panel only; Invert flips the price and every indicator panel together** (Dec 14: user asked for one Invert button for the chart and all indicators). Indicator panels stay on a Normal scale (Log was leaking into RSI and squashing it into a thin strip). There is no separate ⇅ or Invert scale setting per panel any more; an old per-panel setting is kept in storage but ignored.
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
16. **Both wheels show a big rolling list in a strip at the bottom of the chart while you swipe** (moved Dec 14 from the middle of the chart: the user wanted it near the RSI, with only that area blurred and the blur halved). The strip covers the lowest panel (RSI) and the time axis, at least 200 px and at most 55% of the chart; it fades in at its top edge. Blur 1 px and a 28% card-colour tint (was 2 px and 55% over the whole chart). It follows your finger and fades out 0.12 s after you let go. Timeframes: selected row 28 px, other rows 21 px, row spacing 36 px, highlight band 112x40 px. Coins: selected 24 px, others 18 px, band 210 px wide.
17. **Haptic tick on each wheel step.** Android: vibration. iPhone: works on iOS 18 or later in Safari, mainly when the finger lands or lifts, because iPhone only allows it on a real tap. iPad: no web haptics at all, because iPads have no vibration motor.

### Added Dec 13 (evening), matched with India Gann
18. **Price-column labels never sit on top of each other** (raised Dec 13, from a TradingView screenshot). Gann level labels stack 19 px apart in price order, pushed away from the current-price label, which stays on its price. Label colours are made solid so the scale's own numbers don't show through.
19. **Settings, indicators and drawings survive every update.** Saved in the browser (cg-chart, cg-draw…); a safety copy is kept in IndexedDB and put back with one reload if the main copy is ever empty; the browser is asked to keep the site's storage for good. Never rename or drop a saved key, and keep unknown indicators in the list. Note: each browser and app (Safari, Chrome, a home-screen icon, the APK, an in-app browser) keeps its own copy.
20. **Fold arrow under the indicator list.** ⌃ under the main-chart indicator rows folds them into a "⌄ n" chip; the choice is remembered.
21. **Indicator panel price columns stay where they are stretched** (raised Dec 13: RSI snapped back on release). Saved per indicator: RSI and other 0-100 indicators keep it everywhere; open-ended ones keep it for that coin and timeframe. Double tap on the column or Reset fits it again. The drag's release is caught anywhere on the page, because it can end over a legend or a button.
22. **Funding: Binance's 1-year funding on the ticker; tap for every exchange** (raised Dec 13 with a CoinGlass screenshot). 1 Year adds up all funding of the last 365 days, like CoinGlass. The list (Current, 1 Day, 7 Day, 30 Day, 1 Year) shows the biggest futures exchanges in volume order, DEXes marked; an exchange that doesn't answer is left out and counted in a note. CoinGlass colours: red when longs pay, green when shorts pay. Results are kept for an hour.
23. **Room under the bottom bar** (raised Dec 13: the timeframe wheel was hard to swipe at the bottom). 18 px under the pills on the page, and in full screen the phone's home-bar area plus 8 px (at least 18 px). The coin and timeframe wheels are 54 px tall so a swipe up or down has room.

## Check before every publish
- [ ] Phone, iPad portrait, iPad landscape and desktop screenshots of: chart, indicator list, indicator list with keyboard, indicator settings, intervals, watchlists, watchlist search, the ••• sheet, drawing tools, full screen.
- [ ] No sideways scrolling of the page or inside any sheet.
- [ ] No button or field off the screen edge.
- [ ] Every text field stays above the keyboard, also when the browser does not report the keyboard.
- [ ] Tapping a field in a sheet never closes the sheet.
- [ ] RSI reads 0 to 100 in Normal and Log mode and in full screen.
- [ ] Timeframe change and Cubes toggle keep the view.
- [ ] Both wheels: swipe up and down, loop at both ends, rolling list shows and fades, a tap opens the list.
- [ ] Switch coin: candles, ticker, legend and drawings all change; a small coin shows real decimals.
- [ ] Undo and redo: add an indicator, draw a line, undo both, redo both, with a drawing selected too.
- [ ] Add a custom interval from the timeframe wheel: it shows on the wheel.
- [ ] Auto, Log and Invert on the chart switch and light up; ☆ adds and removes the coin.
- [ ] Funding 1Y shows for BTC, ETH and a small coin, and fits at 360 px; tapping it lists the exchanges and the tabs switch.
- [ ] With Cubes on, no two price-column labels overlap.
- [ ] Stretch the RSI column, let go, change timeframe and reload: it stays. Double tap fits it again.
- [ ] Fold and unfold the indicator list; it stays folded after a reload.
- [ ] Watchlist tab: prices load, tapping a coin opens its chart; the header is hidden on Chart only.
- [ ] Pinch, mouse wheel and price-column drag feel faster than the library's default.
- [ ] Full screen on an iPhone: the pills sit just above the home bar with no empty strip; the list button opens the watchlists.
- [ ] The site opens on the chart in full screen; leaving full screen shows the menu; a link ending in #site opens the old start page.
- [ ] Full screen on touch devices (Android app and the mobile webpage): Auto, Log, Invert, Cubes ◆ and full screen sit in their own row at the very bottom, under the pills, 20 px from the edge (or the home-bar area plus 6 px if bigger), and the pills sit above that row, so a wheel swipe is never taken as the phone's home swipe (raised Dec 14: "put the auto login invert button below and wheel thing, the whole card above"). Out of full screen and on desktop the row stays at the chart's bottom right; desktop keeps 18 px under the pills.
- [ ] No bar above the chart: legend line shows the funding (tap opens the list); ◆ and full screen work from beside Auto, Log, Invert; nothing overlaps at 360, 390, 820 px and on desktop.
- [ ] Two timeframe wheels (Dec 13 night): the first runs up to 1M, the second 3D and longer, so 3D, 1W and 1M are on both; the one you turned last is in use and the other is dimmed; swiping either switches the chart.
- [ ] Full screen: no gap between the left and right pills, the timeframe wheels are wider and their labels bigger; BTCUSDT isn't cut at 320, 360 and 390 px.
- [ ] Desktop (mouse, 900 px and wider): starred timeframes as buttons in the left pill at the bottom, after the coin, no timeframe wheels; scrolling on the price column squeezes or stretches it, in Log too.
- [ ] **Price columns respond on every device, every panel** (broke Dec 13 when the chart started opening in full screen: the touch setting was read before full screen was on, so finger drags on the columns scrolled the page instead). Phone and iPad: a finger drag up or down on the main price column and on the RSI column stretches or squeezes it. Desktop: mouse drag and mouse wheel on the main and RSI columns. Run /tmp/tester/sc.mjs-style checks after any change to full screen, chart options, panels or the wheel handler.
- [ ] Timeframe and coin wheels play a soft tick at 7.5% volume on each step (Dec 14: heard at 70% on iPhone, user chose "make it at 25%", then "make it even 70% lower") (Dec 13: 20% was too loud, user asked for a quarter of it, then 10% of that; Dec 14: too quiet to hear on iPhone, user asked for "like 10%"). On iPhone and iPad the coin wheel turns 30% slower (Dec 14: "moving so fast") (Web Audio, starts after the first tap on the page; an iPhone on silent plays no sound), with the vibration tick as before.
- [ ] Watchlists: "+ Another BTCUSDT chart" adds BTCUSDT 2 with its own drawings; prices still load in the lists.
- [ ] Lower indicator panels: ⌃ folds it to a chip and stays after a reload; no ⇅ button. Invert on the chart flips the price, RSI and MACD together, stays after a reload, and turns all back with one more tap.
- [ ] Colour buttons open the 80-colour palette with + for custom colours and an Opacity bar.
- [ ] Wheels show dark ink, never blue, while turning.
- [ ] Funding list: 1 Day to 1 Year are the current rate carried over that time, matching CoinGlass's tabs.
- [ ] No errors in the browser console.
- [ ] chart.js?v and style.css?v bumped in index.html, so phones load the new files (the site can be cached for up to 10 minutes after publishing).

- [ ] **Removing an indicator takes its lines off the chart at once** (bug Dec 13: a removed EMA or other main-chart line stayed until the app was reopened, because only indicators still in the list were cleared). Remove EMA, Bollinger, SMA from the legend and from the picker; the main pane's series count drops each time.
- [ ] **BTC ALL (full Bitcoin history) and IBIT charts** (added Dec 13 on the user's pick). Daily files h/btc.json (USD since July 2010) and h/ibit.json are written to the data branch by scripts/build_history.py during the daily build. BTC ALL: 1D and larger use the file plus Binance's newer days and its live daily candle, with funding and the 24h change from BTCUSDT; smaller timeframes use Binance as usual. IBIT: daily bars only (smaller timeframes show daily with a note), no live feed or funding, change from the last two closes. Both are in the Watchlists sheet as "+ BTC ALL chart" / "+ IBIT chart" and in search. A missing file: BTC ALL falls back to Binance with a note; IBIT shows "file isn't ready yet".
- [ ] **Timeframe changes are instant once a timeframe has been opened** (Dec 14: user asked for very fast switching). The last 10 coin and timeframe charts stay in memory; going back draws them at once, then only the newer candles are fetched. While a finger rests on a wheel item for 0.12 s, that timeframe starts downloading, and after each change the timeframes next to it on the wheel are fetched in the background. Refresh always reloads from the exchange.
- [ ] **Page speed** (Dec 14): the chart library and indicators start downloading in the page's head, and the first candles download alongside the library; live price ticks redraw the legend at most once per frame and skip unchanged text; price numbers use cached number formatters (about 40% less work per second while prices stream).
- [ ] **Changing the timeframe keeps the last candle where it was on the screen** (Dec 14: user said the wheel shouldn't reset the chart). When the latest candle is in view, the new timeframe puts its latest candle at the same distance from the right edge with the same zoom; when you're looking back in history, the same dates stay in view if the new timeframe has them. Also holds after the background refresh of a remembered chart.
- [ ] **Changing the timeframe keeps the price column's top and bottom prices** (Dec 14: "I don't want it to scale vertically. I want it to stay as it was before I changed the time frame"), on Normal and Log, whether Auto was on or not; Auto then goes unlit, and a tap on Auto fits the new candles. Only when the same candles stay in view (latest candle on screen, or the same date); otherwise the column fits.
- [ ] **Looking back in history, a lower timeframe opens on the same date** (Dec 14: "i am on 3D chart in March 2020 ... when i change it to 1D or 4H ... i want that time only"). The date in the middle of the screen stays in the middle: older Binance candles load first ("Loading BTCUSDT candles from Mar 2020…", 8 pages at a time, up to 75,000 candles). 1D, 4H and 1H reach 2020; if a timeframe can't reach the date within 75,000 candles (15m and below for 2020), it opens on the latest candles. If the coin's data starts after that date, it also opens on the latest candles (Dec 14: user wants the current candle, "not to the oldest one").
- [ ] **Nostr sign-in** (Dec 14: user chose "Nostr first", same as India Gann): ••• › Account › Sign in with Nostr. Create a new key (shows the nsec once with a "Save your secret key now" box), paste an nsec, use the Prediction Journal key on this browser, or a NIP-07 extension. Watchlists, indicators, Cubes settings, favourite and custom timeframes, chart type, Log/Invert and drawings for every coin are encrypted with the key (NIP-44) and kept as kind 30078 events tagged crypto-gann on relay.damus.io, nos.lol, relay.primal.net and nostr.mom. On the first sync after signing in, watchlists only this device has are added (same-named lists get each other's coins) and drawings on the same coin are put together, as on India Gann; after that the newest change wins. A copy always stays on this device, signed in or not, and signing out keeps it. Check: create a key on the phone, add a list and a drawing, sign in with the same nsec on a computer, and both arrive; the sheet's checkbox sits left of its words.

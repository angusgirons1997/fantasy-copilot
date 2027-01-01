# Findings ready for the app thread

## F-001 · 22 Dec 2026 · The weekly forecast log drops players and uses the wrong days for Yahoo · new
- **Conclusion:** the Basketball Monster v Yahoo comparison leaves out 16 to 18 rostered players a week, Jokić, Dončić, Şengün and Anunoby among them. Yahoo's game counts cover Sunday to Saturday, not the Monday to Sunday week they are filed under.
- **Evidence:** `projLog` in `firefox/sync.js` keeps a Basketball Monster row only when the spelling matches Yahoo's exactly (`want.has(n)`), not by the `NAMES` rule. The 21 Dec log misses 17, by name. Among players who played every game, in weeks where the two windows differ, Yahoo's count matched Sunday to Saturday for 227 of 228.
- **Also:** the week's results can be read just after midnight New York time. For 14 Dec the late Pacers v Clippers game was missing (20 player-games).
- **Confidence:** Certain on the names (rechecked by a second read), Likely on the window and the early read (checker's count).
- **What it could change:** measurement only, not today's advice. Fixing it before the log for the week of 28 Dec (written from Saturday 26 Dec, US time) gives a clean start. The owner approves.

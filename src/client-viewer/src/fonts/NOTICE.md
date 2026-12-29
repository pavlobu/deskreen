# Fonts

`Supreme-Regular.woff2` and `Supreme-Bold.woff2` are Supreme by the Indian Type Foundry, distributed through
Fontshare under the ITF Free Font License (https://www.fontshare.com/terms). They were extracted unchanged
from the design handoff (`Deskreen-design-handoff-claude`), which embeds them as a 383-glyph subset
(Latin and Latin Extended).

Before the first public release, confirm that the licence allows bundling the font inside a desktop app
(macOS .app, Windows .exe/.msi). If it does not, drop the two files and `css/fonts.css`; every stack in
`tokens.json` already falls back to the system UI font.

Coverage notes that shape the CSS:

- No Cyrillic, Greek or CJK glyphs. `applyLocale()` sets `data-script="system"` for ru, uk, ja, ko, zh,
  and `base.css` then uses the system font for the whole page, so a word never mixes two typefaces.
- No `tnum` feature and proportional digits. Timers and counters use `.dk-num`, which switches to the
  system face with tabular digits, so running times never shift sideways.

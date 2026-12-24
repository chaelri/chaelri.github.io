---
name: charlie-design
description: Charlie's own graphic-design system (from his Graphic Design Workshop deck). Use for ANY visual output - web page, UI, slide deck, pptx, poster, graphic, README banner - and whenever Charlie says "maganda", "modern", "ayaw ko ng bulok/AI-looking", "design this", or asks for a presentation/page. Defines RULES (color roles, type roles, spacing, hierarchy, shapes, effects, checklist), not a fixed theme. ALWAYS ask Charlie for the mood first, then pick the palette, fonts and shape style yourself from that mood. Never reuse the workshop sample look by default.
---

# Charlie's Design System

Source: Charlie's "Graphic Design Workshop" (58 slides, made by hand, no AI; Canva `DAFyH2pH9bo`). This is his taste. The goal is work that looks **human-designed**: confident type, warm paper background, flat colour blocks, ink outlines, hand-drawn marks. NOT: grey slabs, gradient-everything, emoji-as-decoration, symmetrical template cards, kids/cartoon styling, or the "AI deck" look (rounded white cards on pastel + centered everything).

Written fallback + live demos: `design-system/` (open `design-system/index.html`, published at `/design-system/`). All of its content lives in `design-system/system-data.js`. **When Charlie adds or changes a rule, update BOTH this file and `design-system/system-data.js`**, then commit + push.

## 0. Ask the mood first (mandatory)

This system gives **rules, not a theme**. Before designing anything, ask Charlie for the mood/subject unless he already stated it in the request. Ask with one short question (AskUserQuestion, 3-4 mood options + Other), for example: calm/soft, bold/loud, playful, elegant/luxury, techy/dark, warm/earthy, retro, minimal. Also ask what the piece is about if the subject is unclear.

Then, from the mood + subject, **you choose and state in one line**: the palette (mapped to the roles in section 1), the font pair (by role, section 2) and the shape style (flat / outlined / soft / glass, section 7). **Mood only changes color, fonts and shape style. Spacing and size are strict and never change with the mood** (sections 3, 4 and 6 apply in full every time). Do not copy the workshop sample (cream + green + mustard + rust, Glacial/Outfit, ink outlines + pills) unless Charlie asks for "the workshop look" or the mood genuinely fits. Two pieces in a row should not look like the same theme. Charlie can correct the pick afterwards.

Scope note: `house-style` (navy/Nunito/pink) is the devo-app look only. Everything else uses this skill.

## 1. Color = roles, not values

A piece uses **3-4 colors + ink**, each with a job. The hex values come from the mood and subject, never from a fixed list.

| Role | Job | Constraint |
|---|---|---|
| paper | background | warm/neutral tint matched to the mood; never pure white, or flat grey unless the mood is cold-minimal |
| ink | text + outlines on light | a dark tint of the palette, never `#000` |
| primary | brand color, highlight words, dark backgrounds | one hue; the biggest color area |
| shape | big shapes, highlight blocks | second hue or a tint of the primary |
| accent | the spice | one small thing per layout, strong contrast to the rest |
| on-dark | text on primary/ink | usually white or paper |
| mark-red | the "wrong" X mark only | fixed meaning, any red |

Rules:
- Choose the palette by colour theory (monochromatic, analogous, complementary) from the **mood**, or from the subject/photo when there is one. Say the 3-4 hex values in one line before building.
- Paper + ink + primary + shape + accent is the *structure*; the hues are free. Dark mode: primary or ink as background, light text.
- Re-check contrast after choosing (section 6). Neon/glitch (cyan, magenta, white) only on black and only as a deliberate effect.
- **Sample, not default:** the workshop set was paper `#E9E4D9`, ink `#251F1B`, green `#488162`, mustard `#E3BE53`, rust `#A8341C`. Another sample: baptism deck paper `#F1EEE6`, ink `#14262B`, teal `#1F6B77`, aqua `#A9D8DC`, coral `#C4623B`. Use them only to see how roles map; never as the answer.

## 2. Typography

- **Fonts are picked by role, not by name, and chosen from the mood.** One display/body family, optionally one accent. Geometric sans = clean/modern, humanist sans = friendly, serif display = elegant/editorial, rounded = playful, mono = techy. Pick a pair that fits and name it in your one-line pick.
- **Display/body:** any family with Bold + Regular weights that suits the mood. Fallback to a system font of the same class.
- **Accent (optional):** handwriting, italic serif, mono or a second display, small, for annotations only; paired with a hand-drawn arrow if handwriting.
- A serif as main voice is fine when the mood is elegant; otherwise use it only as deliberate contrast.
- **For pptx/Office files use a font installed on Charlie's PC** (known installed: Outfit, Caveat). Never leave a deck in a font that is not installed on his machine.
- Workshop sample, for reference only: Glacial Indifference (fallback Outfit) + Lemon Tuesday (fallback Caveat).
- Know the 3 classifications (display, handwriting, monospace) and 3 strokes (sans, serif, slab); use max 2 families per piece.
- **Hierarchy through weight**: bold key words against regular text; weight contrast beats colour contrast.
- Headings are **bold and tight** (workshop style is lowercase, e.g. "fix 2 spacing issues"; lowercase is a choice, not a requirement). A highlighted word (green or mustard text, or a mustard block behind it) is optional: "2 types of **character spacing**".
- Small labels: UPPERCASE, bold, wide letter-spacing, for real labels only (column heads, buttons, captions that carry information). Never as a decorative chip (see section 6).
- Fonts differ in apparent size at the same point size: judge optically, not by number.

## 3. Type scale = golden ratio (x1.618)

`bigger = x1.618`, `smaller = /1.618`. **One ratio for everything:** font sizes AND corner radii step by x1.618 (radii e.g. 8 / 13 / 21 / 34 px, plus full pill/circle); pick sizes from the scale, not from habit (no 11/12/13/14/15 ladders). From a 100 base: 100 -> 61.8 -> 38.2 -> 23.6 -> 14.6 -> 9. Slide-scale example (px at 1920): 160 / 99 / 61 / 38 / 23 / 14. Use 3 steps per layout at most. Contrast of size is the point: **BIG next to smol**. Never mid-size everything.

## 4. Spacing (the "spacing matters" rules)

1. **Centre the text inside its container**, both axes, using optical centring (descenders and tight line-height shift the box; nudge until it looks centred).
2. **Centre the background shape inside its frame** (a block behind text gets equal margins on all sides).
3. **Spacing is strict.** Every gap, padding and margin is a multiple of the 8px unit (0.1in in pptx), stepping up by x1.618 where a bigger step is needed. Equal things get equal gaps. After it measures right, still check by eye and nudge optically (centring), then re-measure.
4. Letter-spacing: wide for UPPERCASE labels, slightly tight for big display text. Line-spacing: 0.9-1.0 for 2-3 line display headings, 1.3-1.4 for body.
5. **Keep phrases together on a line.** Never let a line break split a thought ("taking students / to the next level", not "taking      to the / students   next level"). Break lines by meaning; never justify text.
6. Never let lines collide or overlap (the fix for stacked headings is leading, not smaller text).
7. White space is a feature: leave a clear margin (>= 6% of the shortest side) and don't fill every corner.
8. **Balance (Charlie, 2026-11-13): always think about balance. What he notices first is uneven heights.** Side-by-side panels/cards share ONE height (grid `align-items:stretch`, panel `display:flex;flex-direction:column`, primary action `margin-top:auto`, media centred in the spare room). Spread visual weight evenly across columns; never leave a tall column next to a short one with dead space under it. When a tool/app has several panels, fit them in one desktop viewport so everything reads at a glance.
9. **Compact cards, breathing margins (Charlie, 2026-11-13).** Do NOT stretch cards to fill the screen: that just makes gaps inside them. Keep cards content-sized (equal height with each other), and centre the whole group vertically in the viewport: wrapper `min-height:100vh` (with the 80% density `zoom`, use `calc(100vh / .8)`), `display:flex;flex-direction:column;justify-content:center`, generous equal padding top and bottom (e.g. 64px). Leftover viewport becomes breathing room, never an empty band under the last row and never airy gaps inside cards. Verify on the real screen (1080p) in Chrome: top margin ~ bottom margin.

## 5. Ratio and canvas

- Square poster 1:1 (1000x1000 or 3000x3000 @ 300 dpi), portrait 4:5 / 9:16 stories, landscape 16:9 slides.
- Converting a poster to portrait means **re-flowing** the layout (recompose, stack), never stretching or cropping text.
- Decide the aspect ratio first, then compose.

## 6. Clarity beats decoration

- "Don't exchange clarity with design." If an effect hurts reading, remove the effect.
- Text on a busy photo needs a solid shape behind it (circle or rounded rectangle in paper/white/mustard), not a faint overlay.
- **Contrast & accessibility (check every chosen palette).** Ratio = (L_light + 0.05) / (L_dark + 0.05), L = relative luminance 0-1 (WCAG); 1:1 identical, 21:1 black on white. Text >= **4.5:1**; large text (>= 24px, or 19px bold) >= **3:1**; icons, outlines and button edges >= 3:1; aim for 7:1 (AAA) on long body text. Hue is not contrast: judge brightness, not color. Never use color alone for status (add a label/icon/underline). Since the mood picks the palette, compute the ratio for every text/background pair (ink on paper, light on primary, text on shape, accent on paper) before building; if a pair fails, darken the darker color or lighten the lighter one, never enlarge the text to dodge it. On photos/gradients measure the worst spot or use a solid shape. Body >= 16px, line-height >= 1.4, tap targets >= 44px, visible focus state. **Run the checker: `python3 .claude/skills/charlie-design/contrast.py paper=#.. ink=#.. primary=#.. shape=#.. accent=#..`** (WCAG math locally, cross-checked against the WebAIM API; exit 1 on a failing pair; `--pair FG BG` for one pair, `--offline` to skip the API). Live checker for people: `design-system/` section 07. When unsure, webaim.org/resources/contrastchecker.
- **No mini label chips (AI slop).** No tiny uppercase pills/tags above or below a title or in a hero: version tags ("DESIGN SYSTEM · V1"), "UPDATED <date>", "14 CHAPTERS", section kickers/eyebrows, decorative status dots. They add nothing the reader needs. A label stays only when the person must act on it or tell things apart by it: a button, a real status in a data row, a name on a photo, a column head. Title + content + the shortest real label, nothing else.
- **No coloured left-edge stripe, ever (Charlie, 2026-11-24).** Never mark a card, list row, callout or legend item with a coloured bar down its left side (`border-left`, `box-shadow: inset 3px 0 0`, a pseudo-element stripe). It is the most recognisable AI-slop tell and it rendered as ugly curved brackets on rounded rows. Show a category colour with something that belongs to the content instead (a ring around the avatar, a swatch, the number or text colour), or leave it out. Charlie has had to say this many times: do not do it again.
- **No ghost buttons / full-width tinted bars (Charlie, 2026-11-19).** A button is either solid (the one primary action: solid primary fill, ink text) or a plain outline/text link (secondary). Never a full-width, translucent tinted slab (`bg-colour/10` + faint border + coloured text): it is huge for what it does, low contrast, and reads as AI slop. Size a button to its label (height 44-48px, 20-24px side padding, centred or left-aligned), not to its container.
- **Smallest text is 12px (Charlie, 2026-11-19).** 10px labels were unreadable on screen. The scale is now 12 / 15 / 24 / 38; nothing is set below 12px, not labels, captions, chart axes or tags. Check the smallest text by eye at real size, not only on the audit.
- **Audit every month and state, not just today (Charlie, 2026-11-19).** The Pag-IBIG fund row only renders in Dec '27 to Aug '28, so a contrast scan of November never saw its white-on-green text. For data-driven UIs, scan the default view AND each distinct variant: other months, rows that only appear for some data, open details, modals, empty and over-limit states. Never leave a bright coloured slab holding grey or white text.
- **Button size follows the pointer and the importance (Charlie, 2026-11-19).** The 44px tap rule is for touch only. On desktop/mouse (>=1024px) buttons are 32-40px tall; on phones 44-48px. Only the one primary action may be the big solid button; secondary and utility actions (back, add, pager) are smaller, text-link or outline. A button never out-weighs the content beside it: if it is taller than the text block it sits next to, shrink it. Do not use 48px everywhere because it passes the tap check; check the same button at desktop width by eye.
- One focal point per layout; the eye should know where to start in under a second.
- Group related items; separate unrelated items by at least 2 spacing units.

## 7. Shapes (the graphic vocabulary)

- **Circles**: background elements (large, partly off-canvas, mustard/green/white), small dots as bullets, a filled circle as the background for a short text.
- **Squares/rectangles**: parallel stripes (decorative lines), tables, flat colour blocks behind text.
- **Rounded rectangles**: chat bubbles, buttons, text backgrounds, real status tags in data rows, 2px ink outline. Not decorative chips.
- **Shape style follows the mood:** flat fills (workshop), outlined with hard offset shadow (`4px 4px 0 ink`, playful/bold), soft rounded + soft shadow (calm/friendly), sharp + thin lines (elegant/minimal), or liquid glass (section 8). Pick one and keep it consistent in the piece.
- Workshop signature details (use when the mood is playful/hand-made): ink outline (2px), name labels attached to subjects only when they actually name someone (`MAUI`, `KD`, `CHARLIE`), hand-drawn green check / red X, hand-drawn arrows, halftone dots and diagonal stripes inside comic-style panels, faint grid-paper background texture, small logo mark bottom-left.

## 8. Effects (use one per piece, on purpose)

liquid glass (second style, see below), clip-mask (photo cut into a circle/blob shape), parallax (subject cut-out overlapping the heading), grain (subtle noise over paper/dark photos), paper design (torn-paper edges on photos), glitch (white + cyan + magenta offsets, on black), neon (blurred outline text, on black), text designs (repeated text, outline, curved text; **outline text = `-webkit-text-stroke` >= 3px + `paint-order: stroke fill` with the fill = the background colour, never `color: transparent`**: variable/modern fonts have overlapping contours that show as stray lines inside the letters). Never stack more than one effect family.

**Liquid glass (Apple-style, a second style, not a lapse in the flat one):** translucent surfaces with backdrop blur (about 16-32px) + saturate, white tint at 8-20% alpha, 1px light inner border (white 25-40%), a soft highlight on the top edge, gentle soft shadow. Gradients and blur are allowed here, that is the point. Needs something colourful behind it to refract. Keep text contrast >= 4.5:1 (darker tint or solid fallback behind text). Don't mix glass with the flat/ink-outline style in the same component.

## 9. Imagery

Vectors/illustrations (flat, one palette) or real photos; cut-outs with a thick paper/white edge; background photos from Pexels with the colour theme matched. Photos get rounded corners or a mask shape, never a default rectangle with a shadow. Never use stock emoji as decoration; emoji only if the content itself is an emoji.

## 10. Layout recipes

Structure only. Colors, fonts and shape style come from the chosen mood, not from these descriptions.

- **Title slide**: huge lowercase two-line title (bold, line-height 0.9), one plain subtitle line, one big circle partly off-canvas, tiny logo bottom-left.
- **Section slide**: green full-bleed background, white lowercase title, 2-3 overlapping circles bottom-right.
- **Comparison (do/don't)**: two equal samples side by side, hand-drawn red X over the wrong one and green check over the right one, short caption under each.
- **Content slide**: one idea. Lowercase heading with a highlighted word at top-left, content in a flat colour block or free on paper, ONE accent annotation in handwriting.
- **List**: numbered circles or plain rows, thin ink dividers, 4-5 items max per slide.
- **Photo grid**: mix of sizes (one big, rest small), consistent gutters, rounded corners, one colour-block tile.
- **Poster (comic panel)**: grid paper background, angled/clipped panels with halftone or stripe fills, name labels on subjects, bordered rounded rectangles for the headline and date/venue.

## 11. Web / UI translation

```css
:root{
  /* palette: fill from the mood (section 0), roles from section 1 */
  --paper:/*bg*/; --ink:/*dark text*/; --primary:/*brand*/; --shape:/*big shapes*/; --accent:/*spice*/; --on-dark:#fff;
  --step-0:1rem; --step-1:1.618rem; --step-2:2.618rem; --step-3:4.236rem; --step-4:6.854rem; /* x1.618 */
  --u:.5rem; /* spacing unit; use multiples */
  --font:/*display+body by role*/, system-ui, sans-serif; --accent-font:/*optional*/;
}
html{zoom:.8} /* house density, see below */
body{background:var(--paper);color:var(--ink);font:400 var(--step-0)/1.4 var(--font)}
h1,h2{font-weight:700;line-height:.95;letter-spacing:-.01em} /* lowercase only if the mood suits */
.label{font:700 .75rem var(--font);letter-spacing:.25em;text-transform:uppercase}
.hl{background:var(--shape);padding:0 .2em}          /* highlight block behind one word */
.pill{border-radius:999px;padding:.2em .8em}           /* outline/shadow per shape style */
```
**House density = 80% (Charlie, 2026-11-13):** every web page renders at what Chrome shows at 80% zoom, while the browser stays at 100%. Author sizes and spacing exactly as in sections 3-4 (16px body, 8px unit), then add `html{zoom:.8}` (the second line of the CSS above). Never ask Charlie to change browser zoom: Chrome keeps one zoom per site, so zooming one page on chaelri.github.io also resizes devo and every other page on that host. Wide screens therefore get larger side margins by default; keep `max-width` as authored. **Desktop only:** wrap it as `@media(min-width:1024px){html{zoom:.8}}`. Phones stay at 100%, because 0.8 would shrink body text to about 12.8px. Accessibility minimums (>= 16px body) apply to the authored size, before the 0.8.

**Mobile is a requirement, not a nice-to-have (Charlie + Kuya, 2026-11-13).** Both use an iPhone 15 Pro Max, so the viewport is usually **430px** (about 420px with browser chrome); it must work at 360-430px and every width up. Rules: no `zoom` below 1024px; 16px gutters; no sideways scroll; tap targets >= 44px; header controls wrap into clean rows (never a ragged 3-row stack); **tables never drop columns on phones** (do not hide Before/After): turn each row into a two-line card (name + main value on line 1, muted `was <before>` + any extra value on line 2) using grid areas; show a label on any value whose column header is gone. Test every web page at 430px and 360px before delivering.

Mobile-first, 16px side gutter, primary/shape as the only large colour areas. Button and card treatment follows the chosen shape style (e.g. outlined pills with hard offset shadow `4px 4px 0 var(--ink)` and hover shift for playful; soft filled for calm; glass per section 8).

## 12. pptx / python-pptx / Canva notes

- 13.333 x 7.5 in, background = the chosen paper colour. Set run fonts to the chosen display font only if installed (else Outfit); PowerPoint falls back to Calibri if not installed, so mention it.
- Build shapes (circles, rounded rects) with no outline except the 2px ink outline where the style calls for it. **No shadows: `shape.shadow.inherit=False` is not enough in LibreOffice; also delete the shape's `p:style` element** (`el.remove(el.find(qn('p:style')))`).
- List rows: put the divider, the dot and the text in one cell; center the dot on the text box's vertical middle; leave >= 0.1in between divider and 2-line text. Heading boxes must end before the next column starts (give the heading a width, let it wrap). Never place text over a circle unless the contrast is >= 3:1 (>= 4.5:1 small).
- Verify by rendering: `soffice --headless --convert-to pdf` then look at it before delivering.
- Lay out on a 12-col grid with 0.9in side margins; align text boxes to the same left edge.

## 15. Fixes Charlie caught (always consider these, 2026-11-13)

1. **Nothing overlaps, at any screen size.** Cards never overlap each other, the header, or a bottom bar. A bottom bar/nav is part of the layout (flex column: header, content `flex:1;min-height:0`, bar `flex:none`), NEVER `position:fixed` over the content. A flex item with `margin:0 auto` loses its stretch and collapses to content width, so give it `width:100%`. After any layout change run a size matrix in Chrome (iframes): 320x568, 360x640, 375x667, 390x844, 412x780, 430x800, 430x932, 768x1024, 1024x600, 1280x720, 1366x768, 1920x1080, checking card vs header, card vs bar, card vs card, sideways scroll. If a tiny phone cannot fit a step, the card scrolls inside itself (fallback), it never spills under the bar. Watch the 1023-1024px gap: use `max-width:1023.98px` for the phone query.
2. **Transition curtain must not reveal the old page.** Keep the curved top, but fade a paper-coloured veil under the curtain while it rises (the old screen disappears behind the curve instead of showing text like the logo in a corner), make the curtain taller than the viewport (`top:-160px`) so the rounded top is never visible when fully covering, and fade the veil out as the curtain lifts.
3. **Confirm before throwing work away.** Any action that discards the current work (new video, dropping a replacement file, clearing) opens a small confirm modal: dimmed backdrop, card with a plain title ("discard this video?"), one sentence of what is lost, two equal buttons (safe one first: "keep editing", then the accent "discard"), Esc and backdrop click = keep. Focus starts on the safe button.
4. **Settings that shape the result live beside the thing being edited.** Length and fps are set in the same card as the video, start time and zoom (desktop: zoom + length side by side, fps below). On phones they get their own early step with the video visible ("timing", then "crop" with a live result preview, then "export"). Do not hide them in a later card.
5. **Test the odd inputs.** Portrait source video (9:16 and 1080x1920), very short clips, empty/cleared fields, a second drop while editing. Check the crop frame stays inside the video and the layout still balances.
6. **Small glyphs need breathing room.** In an icon, the digits/glyph occupy about 60% of the tile with clear colour all around, never touching the edge (tray icon: width 62%, height 50% of the tile).
7. **No dead helper text.** Do not explain what the UI already shows (no "drag the amber window", no limit captions); show limits as live numbers (`5.0s / 12.8s max`, `est. file` next to `actual file`).
8. **Step counters count only the steps inside the app.** The upload screen is not a step: after upload the flow reads `1 of 3 · timing`, `2 of 3 · crop`, `3 of 3 · export` and the bar is 33% / 67% / 100%. Visuals that help the current decision get the free room: on the crop step the live preview takes about half of it and the video the rest; tapping any preview opens it full screen (live mirror, tap or Esc to close).
9. **Long work gets its own loading screen (Charlie, 2026-11-13).** Rendering/exporting/uploading reuse the curtain, in a `render` variant: the title becomes the action ("rendering"), a small portrait frame mirrors what is being processed (captured frames live, then the frames playing through while they are packed), a progress bar fills with a plain message and percent ("capturing frames · 42%", "building your gif · 85%", "done · 0.33 MB"), a beat on 100%, then the curtain lifts onto the result screen. Split the curtain into `coverIn(msg, render)` and `liftOut()` so any long task can wrap itself: `await coverIn(...); ...work + progress()...; swap to the result screen; await liftOut()`. Same on desktop and phone. The lower-right primary button on the last step is the action button ("export gif"), the next step is the result ("done"), where it becomes "save gif".
10. **Verify the output, not just the UI (Charlie, 2026-11-13).** The exported gif once had 100 identical frames (it looked fine, it just did not move) because frames were drawn right after `seeked`, before the new frame was presented: wait for `requestVideoFrameCallback` (registered BEFORE setting `currentTime`, with a timeout) and then check consecutive frames really differ. Play rendered media from the frames on a canvas, not an `<img>` gif, which can sit frozen when the OS has animations off. Any generated file gets a content check (frame count, frames differ, size, dimensions).
11. **Every top-level script constant is defined before first use** (a `$` helper used before its `const` broke the whole page once). After adding code run the page and read the console.

## 16. Poster / graphic rules Charlie caught (2026-11-20, Main Event poster job)

Posters and art-heavy graphics get the same strictness as UI. Charlie caught all of these by eye, so check them before he does.

1. **Look at every render, not just the numbers.** Read the image after each change. "Passes the audit" is not "looks good".
2. **Never change what he already approved.** If a version looked good and he asks for tweaks elsewhere, leave it alone. When a change makes something worse, restore the earlier look.
3. **Text must stay readable.** Run `design-audit/poster-check.js` (edge margin, overflow, text-vs-shape gap >= 32px) AND `design-audit/px_contrast.py` (real pixels behind each text box, text hidden in a second render) on every take and every colourway. audit.js cannot see SVG, gradients or texture behind text.
4. **Spacing is optical, from the edges too.** Details keep the poster margin (>= 6% of width) at bottom and right, never crammed against an edge, a shape, or each other. Equal things get equal gaps.
5. **No divider lines / `<hr>` rules, no mini labels** in posters. Separate with space, not lines.
6. **Round is not a style.** Do not make every element a circle (lights, bulbs, blobs). Use straight bars, angular silhouettes, one or two round things at most.
7. **Texture, not shadow.** For "not flat", use grain, grit, stipple and halftone on flat shapes. No glows, drop shadows, gradients that fake 3D, or fine detail.
8. **Emphasis follows meaning.** The key word gets the weight (MAIN in "The Main Event"): heavy and upright against lighter surrounding words. Say why in one line.
9. **Caps + wide tracking is a valid tool** for detail text (date, time, theme, registration), about .06em at poster size. Re-check line lengths after tracking, it widens text a lot. Titles keep tight tracking.
10. **Long lines are centred**, or split in two. A long line left-aligned beside a short one looks accidental.
11. **Fixed layouts do not reflow.** Poster text gets `white-space:nowrap` and explicit line breaks, then verify the carousel/preview at 1280, 430 and 360px. A wrapped word-per-line block is a defect.
12. **When shifting a textured layer, extend its texture** (clip, rect, filter region) past the shift so no edge shows bare.
13. **Colour variants:** build palettes as CSS variables on the art root (`data-v`), toggle with swatch buttons, and run the contrast check on EVERY variant. Ask which ones to keep; he drops weak palettes (blue, green, red were cut).
14. **Deliverables:** one HD PNG per take per colour (2160x2700 for 4:5), named `<project>-<take>-<colour>.png`, a download button per take that follows the selected colour, copy to the Desktop folder. Verify names match the swatches (zsh arrays start at 1).
15. **Posters on the local page are still unless asked.** No animation or parallax by default.
16. **Title lockup (Charlie, 2026-11-20).** Small connector words ("the") are lowercase italic and sit tight to the key word, not capitalised and not floating far above it. Stack the lockup with real leading so lines never touch, and keep the key word heavier than its neighbours. Pick a title face that stays readable at thumbnail size; if the font is the problem, change the font, not the size.
17. **Artwork never sits on text.** Stars, reels, suns, moons and shapes may sit behind a title only if it stays fully readable; otherwise move or resize the shape. Measure the gap from every shape to every text box (poster-check.js) and look at the render.
18. **Detail text is small and proportional.** Registration / call-to-action lines are one of the smallest sizes, never larger than the date. Emphasis inside a line (e.g. **CCF App**) is weight, not size.
19. **Details are one left-aligned block** with equal gaps (date, time, registration), at the poster margin from the bottom and sides; do not stack them centred, and do not let them crowd the line above.
20. **Remove what the audience flags.** If a viewer says a label or illustration is unnecessary (e.g. "Movie / Gala Night", the clapperboard), remove it, and replace an illustration with something simpler that fits the theme (a ticket stub) rather than leaving a hole. Ask what to replace it with only if no fit exists.
21. **Nothing clipped by its frame.** Check every illustration against the frame edge (film strip, border, margin) in the render, not just the page edge.
22. **Preview controls:** hide (not disable) controls that cannot apply, e.g. Next on the last slide; never clip a selected-state ring on swatches.
23. **Always run the checks unasked** (poster-check.js, px_contrast.py, look at the render) on every take after every change; Charlie should never have to say "run the spacing skill".
24. **Theme (light/dark) switches are instant (Charlie, 2026-11-21).** No colour fades or animated transitions when the mode toggles: add a class (e.g. `theme-instant`) that sets `transition:none!important` on everything, flip the theme, remove the class two frames later. Never leave per-element `transition: background/color` to animate a theme swap.

## 17. Gem glass: real 3D faceted objects (Charlie, 2026-11-24, the debt jar)

Charlie loved this look and wants it reused for any "how much is left / how full" visual. It started as "a 3D jar with shiny liquid, the goal is an empty jar" and he asked for "gem 3D vibe". Reference implementation: `JarFx` in `money/script.js` (production) and the same engine as `GemFx` just above it. Do not redo it from scratch.

**How we got there (so the next one is faster)**
1. Flat SVG jars (gradients, waves, bubbles, a facet fill) were rejected: "totally not gem 3D". A gem look needs real rotating 3D facets, not a drawing of one.
2. Engine = canvas 2D painter's algorithm like `GemFx`: build faces in 3D, rotate (yaw spins, fixed pitch about 0.42), sort by depth, shade each face with diffuse + a tight specular + a slow per-face twinkle. No libraries.
3. Shape = lathe of a profile `[radius, y]` with N=10 sides. Gem facets come from alternating the rings by half a step and joining them with triangles, so the surface reads as cut stones, not a smooth bottle. Poles (radius 0) become fans.
4. Glass = the same lathe: back faces a faint white fill, front faces a faint fill that brightens with light. Lines only on the OUTSIDE: silhouette edges (an edge shared by one front and one back face, brightest) plus the ring outlines (dim). Never the inner triangle web (Charlie: "outer lang na lines tho ganon pa rin yung structure"). Edges with a single face (the open rim) are not silhouettes.
5. Contents = another lathe at 92% radius, cut at every band boundary so each face sits in one band; flat table cap (outer ring, raised inner ring, raised centre) for the surface. One band per item, colour per category, soonest-to-finish on top so it drains first. Give tiny items a minimum share (about 0.09, or 0.5/n) so they stay visible.
6. First render was "masakit sa mata" (harsh): near-white top surface, slanted slivers, busy wires. Chosen fix = **deep jewel**: darker teal/crimson pairs (light, dark) per band, specular x0.5, wire alpha x0.45, metal lid x0.65. Never let one large face go near white. (Soft = muted, clean bands = level rings with no half-step offset; Charlie picked deep jewel.)
7. Gem-lid: grey faceted cylinder + table cap, darkened.

**Navigating the data (what failed)**: tapping thin spinning bands is hard; arrows beside the jar were bad ("arrow is bad"); a dim-everything-else focus mode hides the whole. What works: a list beside the jar in the same order as the layers (face with a ring in the band colour, name, amount left); tapping a row or a band lights that band (lighten + white edge) while the rest stay in full colour and the jar keeps spinning; the row then shows the extra numbers; page the list 5 at a time (jar still shows everything); jumping to a band on another page switches the page.

**Layout**: flat inside its parent, not a card (Charlie: "make it flat within overview"). Jar left (about 5fr), list right (7fr), jar aligned to the top, stats (percent done, per-month total, "empty by <month>") above the list.

**Pitfalls we hit**: the colour-mix helper must accept both hex strings and [r,g,b] arrays; the liquid cap ring must use the same half-step offset as the top side ring or dark slivers appear; scale = min(height/span, width/2.35) so wide shapes never clip; with a `<script type="module">` expose the object on `window` for inline onclick; never animate through the OS reduce-motion setting; a coloured left-edge stripe on the legend rows was rejected (section 6).

## 18. Photo-real posters: how we build them (Charlie, 2026-11-26, Shepherd Staff Christmas Party)

Charlie's preferred poster method. Flat vector takes read "plain", canvas fake-3D (foil text, glossy spheres, satin) read "AI-sh", photo + gradient alone read "plain" too. What he approved (`posters/posters/shepherd-staff/v7.html`):

1. **Brief checklist first.** From the request + any reference the requester sent (e.g. Tito Frank's sample): obviously the occasion at thumbnail size, faith context (CCF is Christian, not Catholic: star of Bethlehem, Bible, cross; never Mary/saint figures), real-not-AI look, ties to the reference, readable, three takes that each have a different vibe.
2. **Real photos from Pexels** (free, no credit). In Chrome on pexels.com, `fetch('/search/<q>/')` and regex `images.pexels.com/photos/(\d+)/` for ids; curl `?w=240` previews into a contact sheet, pick by eye, then curl `?auto=compress&cs=tinysrgb&w=2160`. Prefer photos with built-in copy space: dark bokeh beside a subject, a flat lay with an empty centre, a blank card or paper to print on.
3. **Cut-outs as elements:** `swiftc posters/tools/cutout.swift -o cutout && ./cutout in.jpg out.png` (Apple Vision subject lift). Works on plain or shallow-focus backgrounds, fails on busy scenes; key out leftover white wall by colour if needed. Match perspective (no side-view objects on a top-down flat lay), scale and light (warm `sepia`/`brightness` filter, a glow under them so they sit on something), or drop them.
4. **Three distinct vibes**, e.g. A dark photo + text on the dark side (the tree), B real object as the medium: the event printed on a real invitation card with `mix-blend-mode:multiply`, C bright centred flat lay with ink type. Never two takes with the same layout and mood.
5. **Type**: flat, no foil or gloss. Cinzel caps (org, THANKSGIVING, details) + Playball script (title), logo lockup = CCF logo mask + Futura caps. Verse = two-tier: script line + gold caps key words (GRACE & FAITHFULNESS). Lockup white on dark photos; on light/printed surfaces use the surface ink colour. **No pill or shape behind the lockup, no flat CSS ribbon banners**: find a clean spot in the photo or print it on the object.
6. **Still**: no hover parallax, no animation.
7. **Judge every render** (section 13 item 12) and run `contrast.py` on light backgrounds (gold on beige needed darkening to #7E5C16). When he rejects a treatment, remove it from every take.
8. **Deliver**: `?still=x` export at 2160x2700 via headless Chrome, Desktop folder, posters gallery entry; keep earlier simple versions as options when he asks.

## 19. Gem chibi character (Charlie picked option A, 2026-11-28)

The playable character for 3D pages/games. Reference implementation: `.claude/skills/charlie-design/gem-chibi.js` (Three.js r170 ES module: shapes, rig, skeleton view, 9 animations, palettes). Import it; never rebuild from scratch.

**Look (why A works).** Separate gem parts with small gaps (0.07) between head, body, arms and legs, so each part reads on its own. Chunky 6-sided shard limbs (fat x1.2-1.3), as solid as the body. Big facets: body and head are 10-sided JarFx lathes (alternating half-step rings), not smooth spheres. Strong silhouette: wide shoulder line on the body gem, round head gem. Chibi proportions: about 2 heads tall (head scale 1.45, body 0.98, legs 0.56, arms 0.64). No face by default (`eyes:true` adds two dark gem eyes low on the face).

**Rendering.** Same as GemFx: a ShaderMaterial with flat normals from `dFdx/dFdy`, a view-space light (-0.45, 0.75, 0.55), colour = mix(dark, light, 0.25 + diffuse*1.1), a tight specular (pow 22) plus a per-face twinkle (`sin(t*2.2 + faceId*1.7)^14`) mixed toward white. `THREE.ColorManagement.enabled=false` and `outputColorSpace=LinearSRGBColorSpace` so the hex pairs render as on the canvas gems. Palettes = [body light, body dark, limb light, limb dark]: rose (A's), cyan, amethyst, emerald, gold. Hurt flashes red through a shared `uFlash` uniform.

**Rig.** root (ground) > air (jump height) > flip (spins/flips about the body centre) > hips (bob, sway, twist; legs hang here) > spine (body gem; squash/stretch, lean) > neck (head; lags a beat, looks around) + shoulders (arms). `setView('gem'|'skeleton'|'both')`: skeleton = gold bone lines + pink joints drawn on top, gems as a faint wireframe.

**Joints (optional).** `buildGemChibi({joints:true})` splits each arm and leg into two shards with an elbow/knee pivot (`parts.elbows`, `parts.knees`; hand = end of `parts.elbows[i]`, length `arms[i].userData.lowerLen`). Knees flex on the swing leg, jumps tuck, the bow draw folds the forearm. Used by the arena game; the default stays single-shard A.

**Animations** (`play(name)`, every frame `tickGems(t)` + `update(dt)`): idle (breathe), idle2 (look around), idle3 (wave), walk, run (lean + bigger bob), jump (crouch, stretch, tuck, land squash), jump2 (spin star jump), doublejump (second kick + forward flip), hurt (knock back, head shake, red flash). Walk rules from chibi research: short quick steps, bob up while passing, squash on contact, hip sway + twist, head lags behind the body.

**What Charlie rejected on the way:** floating shards orbiting the head; a gem heart in the middle of the body; the bean/pear body with separate feet and mitten hands (head merged into body, thin arms, blobby); auto-spinning previews (show a fixed 3/4 view, drag to turn).

## 20. TLW options: real-thing accuracy & editorial craft (Charlie, 2026-12-23)

When building a `tlw` (temporary local website) to compare UI or game options, **recreate the real thing as accurately as possible** — never a loose wireframe, simplified placeholder, or "vibe" stand-in.

- **Use the real assets, CSS, and markup from the live app/game:** copy or load the actual fonts, exact CSS classes, colors, radii, icons, hero portraits/renders, and surrounding controls (e.g., for Gem Arena `#brSet`, use the real hero icons/portraits, real squircle `.brC` styling, real buttons/toggles, and real game backdrop — never placeholder circles or rough stand-in faces).
- **Editorial gallery branding & hierarchy (Claude Opus bar):**
  - Give the TLW page deliberate gallery contrast against the component: when showcasing light/cream UI cards, use a rich warm dark studio page backdrop (`#2b2018`–`#33251c`) + slightly lighter borderless `34px` showcase stages (`#4f3d29`–`#59452f`) so the component pops like a studio artifact (flip to warm paper when showcasing dark components).
  - Confident BIG vs smol type: `61px` italic display `h1`, `38px` italic option `h2` (`A. Picture book`) on its own line, a clean `16px` 1-line description underneath (never cram `Title · subtitle` + outline button onto one cramped row).
  - **Solid primary Pick buttons (never thin outlines):** anchor a solid, high-contrast primary pill (`use A`, `height: 48px`, `border-radius: 34px`, solid primary/gold fill + dark ink, `white-space: nowrap`) cleanly underneath each stage.
  - **Warm celebratory active states on light cards:** highlight active tiles with warm primary/gold fill + dark ink (or distinct rich per-item storybook palette footers like gold/teal/plum) instead of heavy black `#1e1612` strips.
- **True structural & metaphorical variety + tactile micro-interactions:** each option (A, B, C) must explore a genuinely distinct interaction & visual metaphor — e.g. an expanding `flex-grow` accordion where the active card opens wide, a sliding-pill stage with floating 3D objects that lift and orbit, and a 3D-flipping tactical field chart — never 3 minor skin swaps of the same rectangle.
- **Outer showcase stage, compact inner card:** equalize row heights on the outer borderless showcase stage (`display:grid; place-items:center`), NEVER by stretching the inner component card (which leaves dead empty space inside short cards like `Before`) and NEVER wrap options in `1px` outer card borders.
- **Zero AI-slop micro-chrome & zero ellipsis-cut short titles:** no uppercase eyebrow/category tags (`BEFORE`, `3-UP SVG SCENES`), no filler footnotes beside Pick buttons, never let Pick buttons wrap onto two lines on mobile, and **never truncate short 2-word card/map titles with `text-overflow: ellipsis` (`rand...`, `hollo...`)** in narrow collapsed slices — stack the two words cleanly onto two centered lines instead.
- **Compact data-driven code (~350–600 lines):** generate repeated options, compound art, and 3D worlds from compact data + reusable JS helpers instead of pasting 1,300+ lines of bloated CSS/SVG.
- **Strict CSS selector scoping:** never write bare descendant selectors like `.art-box svg { width:100%; height:100% }` (which blow up nested badge/checkmark SVGs over the artwork) or broad resets like `.card button { color:inherit; background:none }` that override child button classes (like `done`). Whenever a container sets a `.container button` base rule (e.g. `.brC button { color: inherit }`), **always qualify child button overrides with the container selector (e.g. `.brC .brDone { background: #4A3828; color: #F6F0E1 }`)** so specificity never produces invisible text; scope artwork (`svg.art`) and badges (sibling `.tick`) by explicit class.
- **Native 430px fit + `@container (max-width: 480px)` compact pass + full 3-mode orientation switcher + themed `tlwPanel`:** the default view must fit 430px phones natively with zero horizontal clipping — always set `min-width: 0` on flex/grid children and add a `@container (max-width: 480px)` compact shrink pass for dense multi-column controls (like 3-up hero steppers and expanding accordions) so buttons never clip at 430px; **for landscape apps/games (like Gem Arena), the top viewport bar must ALWAYS include all 3 modes — `desktop`, `iPhone upright (430px)`, and `iPhone sideways (932×430)`** (never drop the sideways landscape mode); always set `--card`, `--bg`, `--ink`, `--muted`, `--line` on `:root` so `tlw.js`'s answer panel matches the page palette (e.g. matching warm cream card `#F6F0E1`).
- **Real verification & honest confidence:** verify rendered screenshots across desktop, 430px portrait, and 932×430 landscape (for landscape apps/games). If renders were not inspected by eye in a browser, cap `window.TLW_CONFIDENCE.score` at `6/10`.

## 21. Procedural illustration, SVG & 3D diorama craft (Charlie, 2026-12-23)

When a UI, card, or game TLW needs custom illustrations, SVGs, icons, or miniature worlds, craft them like a real studio illustrator — never sparse clipart or coarse geometric placeholders.

- **Shared HiDPI (2x DPR) procedural art engine with ONE directional light vector (`[-0.48, 0.72, 0.5]`):**
  - `facets()` — fine triangulated low-poly meshes (`12–16` cols × `4–6` rows) for skies, meadows, water, and backgrounds with **subtle `4–7%` seeded per-triangle value jitter** (never coarse `7×3` high-contrast patchwork triangles!).
  - `stone()` — cut-gem crown-and-table polygons shaded from the shared light vector + subtle white specular facet; reuse consistently for foliage lobes, suns, moons, boulders, craters, lanterns, and seals.
  - `strips()` — 5-band cylindrical shading strips (`[0.12, 0, 0.3, 0.62, 0.95, 1]`) for rounded towers, columns, trunks, and waterfalls.
  - **Zero heavy black inner outlines on small scenes:** never trace tiny trees, roofs, hills, or clouds with `1.5–2.5px` dark strokes inside thumbnails. Use layered atmospheric color planes and value contrast; reserve dark ink strokes only for focal emblems or outer frames.
- **Compound forms & 4+ depth planes (never lone single-shape primitives):**
  - **Compound organic foliage:** every bush or tree canopy is a **cluster of 5–6 overlapping `stone()` lobes** with varied scales and hue mixes (never a single lone hexagon); every pine is **3 stacked split-lit triangles** (lit left half, shaded right half); ferns fan out as 7–9 split-lit blades.
  - **Compound architecture & midground density:** never draw 2 bare boxes with triangle roofs — build rich silhouettes with central keep + flanking towers + side wings + crenellated walls + dark arched windows/doorways (`arch()`), banners/flags, perspective-tapered flagstone paving rows, inlaid emblems, and gate lanterns.
  - **Always compose 4+ depth planes & frame the corners:** (1) fine faceted sky + ringed celestial body/stars, (2) distant shaded hills or staggered tree line, (3) detailed hero landmark/river/bridge midground with arched architectural openings (`arch()`), perspective flagstones, and water rims, (4) **dense foreground corner foliage** (5-lobe bushes/fanning ferns anchoring the lower corners so scenes feel framed and deep, never bare), soft directional cast shadows under every object, 1–2 charming micro-details (peeking eyes with white glint dots, moon reflection in pond, glowing fireflies, fanned playing cards or jagged 16-segment shadowed torn-paper split for "random"), and clean unobstructed copy space.
- **Multi-object 3D miniature worlds floating large (~80% tile fill) on open card surfaces:**
  - Whenever the subject is 3D/faceted (Gem Arena, jars, collectibles), build at least one option using the Section 17 painter's-algorithm `lathe()` engine with **multi-object dioramas** placed across a sculpted floating island/plinth (e.g. central keep + 4 corner towers + crossed roads + inlaid star + perimeter bushes; or curved river ring + waterfalls spilling off the rim + hollow tree + 9 pines + plank bridges — never just 3 stacked cones centered at `x=0`).
  - **Project 3D objects LARGE (~80% of the tile width/height, `scale = Math.min(w/2.2, h/2.2)`) on an open/transparent card surface** (such as warm parchment with a smooth sliding highlight slab behind the chosen tile) — NEVER shrink a tiny 3D object to ~50% width or trap it inside a dark rectangular cutout box.
- **Custom SVG icons, badges & portraits (zero-black-outline Opus standard):**
  - Never ship flat single-stroke circles, hollow-donut placeholders, or **black-outlined pawn/stick silhouettes**. Build portraits, avatars, badges, gem seals, and checkmark ticks from **zero-stroke multi-facet SVG polygons** (crown facets `c1..c5` + bright inner table + diagonal specular glint triangle; for gem-chibi faces add two dark oval eyes with tiny white catchlight dots, zero outer black stroke) with subtle playful motion (e.g. outer gem rotating `36deg` on select while the inner glyph stays level).

## 22. Iterating a design with Charlie (2026-12-24, Elevate Christmas poster)

General, for any design:
1. **"Revamp" means refine.** Keep what he already likes, change one thing at a time, show the previous as "Before". If a new take loses it, go back.
2. **Decorations look placed, never sprinkled.** Tiny flat dots read as dust. Give them a real shape, the piece's own texture and shadow, and a reason to be there (hanging stars).
3. **Balance by alignment.** Mirror the two sides and level them with something real (logo, a title line). Add variation only subtly.
4. **Text gets optical space.** Check the edges and the last character: a technically clear "!" still felt crowded.
5. **Font round last.** Once the layout is approved, offer 6-8 title fonts including cursive, with the current one as reference.

"Elevate / paper-cut" style only (do not force onto other designs):
- Figures and objects are faceted (hexagon heads, straight cuts), not circles or ellipses. Big shapes like a glow or waves can stay round and smooth.
- One silhouette colour per group (Mary, Joseph and the baby match).
- Carry the accent colour once, boldly (red waves answering the red ground), not as small ornaments.
- Caption: one short line about the message, the greeting, one sparkle emoji, one hashtag: "A Savior has been born for us. Merry Christmas, Elevate East Ortigas! ✨ #ElevateEastOrtigas".

## 14. Reusable pieces (copy these, Charlie likes them)

**Loading-screen curtain (screen change).** Reference implementation: `gif-maker/index.html` (search `#curtain` and `async function go`).
```html
<div id="curtain"><div class="cw"><strong>name <span>app</span></strong><div class="cbar"><i id="cbarI"></i></div><small id="cmsg">loading</small></div></div>
```
```css
#curtain{position:fixed;inset:0;z-index:100;background:var(--primary);color:var(--paper);display:flex;align-items:center;justify-content:center;transform:translateY(101%);pointer-events:none;border-radius:50% 50% 0 0 / 96px 96px 0 0}
```
```js
async function go(fn, msg){            // 1 cover  2 swap screens  3 loader  4 lift away, new screen builds in
  await c.animate([{transform:'translateY(101%)'},{transform:'translateY(0)'}],{duration:520,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'}).finished
  fn(); bar.animate([{width:'0%'},{width:'100%'}],{duration:700,fill:'forwards'}); await wait(780); playIntro()
  await c.animate([{transform:'translateY(0)'},{transform:'translateY(-101%)'}],{duration:600,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'}).finished
  c.getAnimations().forEach(a=>a.cancel())   // reset to translateY(101%)
}
```
Always use the Web Animations API (ignores the OS reduce-motion that is ON on Charlie's PC). Inner pieces: `rise` keyframes (16px up + fade, .5s, 60ms stagger) under `html.anim`.

**Phone = steps, not scrolling (Charlie, 2026-11-13).** Below 1024px the app fits `100dvh` with NO page scroll: split the desktop cards into steps (e.g. upload > crop > settings > export), show one at a time, with a fixed bottom bar: progress bar + label ("2 of 4 · crop") on one line, then Back / Next buttons (equal columns, `white-space:nowrap`, 56px tall). Step change = current card slides out 32px + fades (180ms), next slides in from the other side (360ms). Test at 430x800 and 412x780: every step must fit without inner scroll (internal scroll only as a fallback on 360px phones). Never let a button label wrap to two lines.

**PWA app icon.** Make a set with a small Python/PIL script (see `gif-maker/icons/make_icons.py`): 192 and 512 `any` (rounded), 512 `maskable` (full bleed, content inside the central 80% safe zone), 180 `apple-touch-icon` (full bleed, iOS rounds it), `favicon.svg` + `.ico` (simplified: no thin ring, the main shape bigger). Icon = the app's own subject on the dark/paper tile + one accent ring; flat, two colours. Add `manifest.webmanifest` (name, short_name, start_url `./`, display standalone, background/theme colour = paper) and a small network-first service worker for offline.

## 13. Pre-flight checklist (run before delivering)

0. **Asked the mood** (or it was stated) and stated the palette + fonts + shape style in one line. Not the workshop sample unless requested or truly fitting.
1. Background is the chosen paper (or primary/ink on purpose), not default white/grey.
2. Only the chosen palette; <= 4 colours + ink, each with a role.
3. <= 2 font families picked by role from the mood; headings bold and tight.
4. Font sizes AND corner radii follow x1.618 exactly (no off-scale sizes); clear BIG vs smol contrast; no more than 3 sizes per layout.
5. Text is centred in its containers; every gap is on the 8px unit and equal for equal elements, and looks right by eye; no phrase split across lines; nothing collides.
6. **`contrast.py` run on the chosen palette with no failing pair**, and contrast >= 3:1 (large) / 4.5:1 (small). Text on photos has a solid shape behind it.
7. Shapes are flat, or deliberately liquid glass (never half and half); circles/rects/rounded rects used with purpose; no emoji decoration.
8. **Balanced:** side-by-side panels share one height, weight is even across columns, cards are compact, and the group is centred with equal margin above and below. One focal point; one accent annotation at most; plenty of white space; **no decorative mini label chips** (eyebrow, version, date, count, kicker).
9. Looks designed for THIS subject and mood, with one consistent shape style. If it looks like a generic template or like the last piece, redo it.
10. **Screen changes are real animations, not fades (Charlie, 2026-11-13).** Moving between views (upload -> editor, back) plays a loading-screen curtain: a full-viewport primary-colour sheet with a curved top edge wipes up (~.5s, `cubic-bezier(.7,0,.2,1)`), the screens swap while it covers, it shows the wordmark + a progress bar + a short message ("loading your video") for ~.8s, then lifts away upward while the new screen builds in (header and cards rise 16px + fade, pieces inside stagger by 60ms). Drive it with the Web Animations API (`el.animate`) so it is independent of `prefers-reduced-motion`: **Charlie's Windows PC has OS reduce-motion ON** and he explicitly wants to see the animation, so do not gate it on that setting. Buttons show progress ("rendering 42%"), locked controls fade up when they unlock.
11. **Verified in Claude in Chrome (mandatory for every web/HTML design job).** Open the real page and check it against rules 3-5 and 8 before delivering; never ship on code review alone.
    - Chrome blocks `file://`: serve the folder (`python3 -m http.server <port> --bind 127.0.0.1`), navigate to it, kill the server after.
    - Run a JS audit: horizontal overflow, font sizes and radii on the x1.618 scale, text centred in pills/bars/circles (range rect vs box), collisions, equal card heights, aligned dividers/baselines, even table columns, row labels not wrapping.
    - Take real screenshots of every section and look at them (uneven image sizes, cramped legends and cramped label-to-cell gaps only show by eye).
    - `resize_window` may not change the viewport: test mobile (430px = Charlie and Kuya's iPhone 15 Pro Max, and 360px; 16px gutters, no sideways scroll, nothing hidden that desktop shows) in a fixed-position iframe and measure inside it.
    - Fix, re-check, then report what passed and what was fixed.
12. **Judge it before showing it (Charlie, 2026-11-26).** After every render, look at it and ask out loud, then answer honestly in the reply:
    - **Does anything look awkward?** (cramped, floating, clipped, pasted-on, mismatched scale or lighting, odd gaps)
    - **Does anything look weird?** (off-theme, wrong mood, AI-looking shine, cheap fake shapes like flat CSS ribbons)
    - **Is it good from a UI/UX perspective?** (one-second read of what it is, clear hierarchy, every detail findable, readable at thumbnail and phone size)
    - **Does it satisfy the brief?** Write a checklist from the brief and any reference (e.g. "obviously Christmas at thumbnail size", faith context, ties to the requester's sample) before building; score each item per take.
    Fix every fail and re-render before delivering. Never hand over with just "there it is": the reply states, per take, what passes, what was fixed, and anything still weak.
13. **TLW options match the real thing + Opus craft bar (Charlie, 2026-12-23).** Real app CSS/fonts/assets/proportions; editorial gallery contrast backdrop + 61px/38px italic hierarchy + solid primary Pick pills (`use A`, never outlines, never wrapping); warm primary/gold active tile highlights (never heavy black bars on light cards); never ellipsis-truncate short card titles in narrow slices (stack 2 words cleanly); true structural variety across A/B/C with multi-object 3D `lathe()` worlds projected large (~80% tile fill) on open surfaces (no small objects in dark cutout boxes); fine 14×5 faceted skies (4–7% jitter), 5-lobe foreground corner foliage, arched architectural openings & flagstones, zero-black-outline multi-facet SVG portraits/badges with eye catchlights (no stroked pawns), soft cast shadows, real codebase landmarks, and unobstructed copy space; borderless outer stage keeping inner cards compact; compact ~350–600 line code with container-qualified child button rules (`.brC .brDone`) and class-scoped SVGs; `min-width: 0` + `@container (max-width: 480px)` compact pass so 430px never clips + all 3 viewport modes for landscape games (desktop, 430px upright, 932×430 sideways) + themed `tlwPanel`; cap `TLW_CONFIDENCE.score` at 6/10 if unviewed.

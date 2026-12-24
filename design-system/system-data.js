/*
  CHARLIE'S DESIGN SYSTEM - single source of truth for the website.
  To add or change anything, edit ONLY this file (index.html renders it).
  Keep .claude/skills/charlie-design/SKILL.md in sync (same rules, text form).

  Section shape:
    { id, num, title, kicker, lead, demo, rules:[{t:'bold lead', d:'detail'}], dos:[..], donts:[..] }
  `demo` picks a built-in live demo: palette | type | scale | spacing | clarity | ratio | shapes | effects | recipes | web | code
  New demo = add a renderer in index.html's DEMOS object.
*/
window.SYSTEM = {
  meta: {
    name: "charlie's design system",
    source: "Graphic Design Workshop (58 slides, made by hand, no AI) - Canva DAFyH2pH9bo",
    updated: "2026-12-24",
    skill: ".claude/skills/charlie-design/SKILL.md"
  },

  tokens: [
    { name: "paper", hex: "#E9E4D9", use: "default background. warm cream, never pure white", ink: "#251F1B" },
    { name: "ink", hex: "#251F1B", use: "text + outlines on light. never #000", ink: "#E9E4D9" },
    { name: "green", hex: "#488162", use: "primary brand, highlight words, dark backgrounds", ink: "#FFFFFF" },
    { name: "mustard", hex: "#E3BE53", use: "secondary, highlight blocks, big shapes", ink: "#251F1B" },
    { name: "rust", hex: "#A8341C", use: "accent. one small thing per layout", ink: "#FFFFFF" },
    { name: "white", hex: "#FFFFFF", use: "text on green, panels on paper", ink: "#251F1B" },
    { name: "mark-red", hex: "#E35353", use: "the wrong X mark only", ink: "#160F0D" }
  ],

  fonts: [
    { role: "display + body", name: "Glacial Indifference", fallback: "Outfit", weights: "workshop sample only. pick the real family from the mood (geometric = modern, humanist = friendly, serif = elegant). Bold + Regular. in pptx use a font installed on this PC (Outfit, Caveat)" },
    { role: "accent (optional)", name: "Lemon Tuesday", fallback: "Caveat", weights: "workshop sample: small, slanted handwriting in the accent color. other moods: italic serif, mono or a second display" },
    { role: "serif (rare contrast)", name: "Playfair Display", fallback: "serif", weights: "never the main voice" }
  ],

  scale: { ratio: 1.618, base: 100, labels: ["100", "61.8", "38.2", "23.6", "14.6", "9"] },

  sections: [
    {
      id: "palette", num: "01", title: "color & theme", kicker: "tokens", demo: "palette",
      lead: "color is a set of roles (paper, ink, primary, shape, accent), not fixed values. ask the mood, pick 3-4 colors for it, keep them for the whole piece. the swatches are a sample.",
      rules: [
        { t: "the system gives rules, not a theme.", d: "claude asks for the mood first, then picks the palette, fonts and shape style from it. only the roles are fixed: paper, ink, primary, shape, accent. spacing and size never change with the mood." },
        { t: "the swatches below are one sample.", d: "the workshop set shows how roles map to colors. it is never the default answer. a teal invitation gives teal + aqua + coral; a calm mood gives something else entirely. re-check contrast after choosing." },
        { t: "paper, never default white.", d: "the background is a tint matched to the mood (the sample uses warm cream #E9E4D9). primary or ink only when you mean it." },
        { t: "black on light, white on dark.", d: "general rule for text. transparent and alternate accents are the only exceptions." },
        { t: "contrast is accessibility.", d: ">= 3:1 for large text, >= 4.5:1 for small text. unsure? use a contrast checker." },
        { t: "use color theory.", d: "monochromatic (shades of one hue) or complementary (opposites). derive the palette from the subject photo when there is one." },
        { t: "neon and glitch live on black only.", d: "cyan #00F0FF, magenta #FF00E5, white. a deliberate effect, never the default." }
      ]
    },
    {
      id: "type", num: "02", title: "typography", kicker: "type", demo: "type",
      lead: "bold, tight, with weight contrast. the font itself is flexible; the roles and pairing are the rule.",
      rules: [
        { t: "fonts are picked by role, from the mood.", d: "one display/body family, optionally one accent. geometric sans = modern, humanist = friendly, serif = elegant, rounded = playful, mono = techy. Glacial Indifference + Lemon Tuesday is just the workshop sample." },
        { t: "headings are bold + tight.", d: "line-height 0.9 to 1.0 for 2-3 line display text. lowercase is a mood choice (playful, casual), not a requirement." },
        { t: "highlight a word when it helps.", d: "primary or shape color on the word, or a shape-color block behind it. optional." },
        { t: "small labels are usually UPPERCASE.", d: "bold, small, wide letter-spacing, for real labels only (column heads, buttons, captions that carry information). never as a decorative chip, see clarity." },
        { t: "max 2 families.", d: "know the 3 classes (display, handwriting, monospace) and 3 strokes (sans, serif, slab). pair, don't pile." },
        { t: "hierarchy through weight.", d: "bold the key words, keep the rest regular." },
        { t: "judge size optically.", d: "fonts of the same point size look different. adjust by eye." }
      ]
    },
    {
      id: "scale", num: "03", title: "size = golden ratio", kicker: "scale", demo: "scale",
      lead: "bigger = x 1.618. smaller = / 1.618. BIG next to smol. never mid-size everything.",
      rules: [
        { t: "one ratio for everything.", d: "x 1.618 is the step between font sizes AND between corner radii (and spacing when you want a step bigger). pick sizes from the scale, not from habit (no 11/12/13/14/15 ladders)." },
        { t: "three steps per layout.", d: "pick a big, a medium, a small from the scale. no fourth." },
        { t: "slide scale (px @1920).", d: "160 / 99 / 61 / 38 / 23 / 14." },
        { t: "web scale (rem).", d: "6.854 / 4.236 / 2.618 / 1.618 / 1 / .618." }
      ]
    },
    {
      id: "spacing", num: "04", title: "spacing matters", kicker: "space", demo: "spacing",
      lead: "most amateur designs fail on spacing. fix these two first: center the text, center the background.",
      rules: [
        { t: "center the text inside its container.", d: "both axes, optically. descenders and tight leading shift the box, so nudge it." },
        { t: "center the background shape inside its frame.", d: "a block behind text gets equal margins on every side." },
        { t: "spacing is strict.", d: "every gap, padding and margin is a multiple of the 8px unit (0.1in), stepping by x 1.618 for bigger gaps. equal things get equal gaps. then check by eye and nudge optically. equal padding where the layout is meant to feel even." },
        { t: "house density is 80%.", d: "every web page renders as Chrome shows it at 80% zoom while the browser stays at 100%: author sizes normally, then add html{zoom:.8}. desktop only (min-width 1024px); phones stay at 100%. never change browser zoom per page; chrome keeps one zoom per site, so it also resizes devo and every other page on the host." },
        { t: "mobile is a requirement.", d: "charlie and kuya use an iphone 15 pro max (about 430px, sometimes 420), so every page must work at 360-430px and up. no zoom on phones, 16px gutters, no sideways scroll, 44px tap targets, header controls wrap cleanly. tables never drop columns: each row becomes a two-line card (name + main value, then muted 'was' value + extras). test at 430px and 360px before delivering." },
        { t: "letter-spacing.", d: "wide for UPPERCASE labels, slightly tight for big display text." },
        { t: "line-spacing.", d: "0.9-1.0 for display, 1.3-1.4 for body." },
        { t: "keep phrases together.", d: "break lines by meaning. never split a thought, never justify." },
        { t: "nothing collides.", d: "overlapping lines are fixed with leading, not by shrinking text." },
        { t: "white space is a feature.", d: ">= 6% margin of the shortest side. don't fill every corner." },
        { t: "compact cards, breathing margins (charlie, 2026-11-13).", d: "don't stretch cards to fill the screen: that only creates gaps inside them. keep cards compact (content-sized, equal height), and centre the whole group vertically with generous, equal margin above and below. leftover viewport becomes breathing room, never an empty band under the last row and never airy gaps inside the cards. check the real screen (1080p and a laptop)." },
        { t: "screen changes are real animations (charlie, 2026-11-13).", d: "moving between views plays a loading-screen curtain: a full-screen primary sheet with a curved top wipes up, the screens swap under it while it shows the wordmark, a progress bar and a short message, then it lifts away and the new screen builds in (cards rise and fade, pieces stagger). use the web animations api so it ignores the os reduce-motion setting: charlie's pc has it on and he wants to see the motion. buttons show progress, locked controls fade up when they unlock." },
        { t: "phone is a step flow, never a scroll (charlie, 2026-11-13).", d: "below 1024px the app fits the screen with no page scroll: split the desktop cards into steps (upload, crop, settings, export), one at a time, with a fixed bottom bar: progress bar and label on one line, then back and next buttons. cards slide out and in from the side. test at 430x800: every step fits, no button label wraps to two lines." },
        { t: "app icon and pwa kit (charlie, 2026-11-13).", d: "icon = the app's own subject on the dark tile plus one accent ring, flat, two colours. make 192 and 512 (rounded), 512 maskable (full bleed, content in the central 80%), 180 apple-touch, favicon svg and ico (simplified). add a manifest and a network-first service worker. generator script lives in gif-maker/icons/make_icons.py." },
        { t: "nothing overlaps, at any screen size (charlie, 2026-11-13).", d: "cards never overlap each other, the header or a bottom bar. bottom bars sit in the flex flow, never fixed over content. test a size matrix (320x568 up to 1920x1080) and the 1023-1024px gap. tiny phones scroll inside the card as a fallback, never under the bar." },
        { t: "curved loading curtain, no peeking (charlie, 2026-11-13).", d: "keep the curved top edge, but fade a paper veil under it while it rises and make the curtain taller than the screen so the old page never shows in the corners." },
        { t: "confirm before discarding (charlie, 2026-11-13).", d: "new video or a replacement drop opens a confirm modal: dimmed backdrop, plain title, one sentence of what is lost, keep editing (first) and discard (accent). esc and backdrop click keep the work." },
        { t: "settings live beside the thing they shape (charlie, 2026-11-13).", d: "length and fps sit in the same card as the video, start and zoom. on phones they get an early step with the video visible, then crop with a live preview, then export. also test portrait sources, cleared fields and a second drop." },
        { t: "balance: equal heights (charlie, 2026-11-13).", d: "always think about balance, the thing he notices first is uneven heights. side-by-side panels and cards share one height (stretch the row, push the action to the bottom, centre the media in the spare room). spread weight evenly across columns: no tall column next to a short one with dead space under it. the whole page should read evenly in one glance." }
      ]
    },
    {
      id: "ratio", num: "05", title: "ratio & canvas", kicker: "format", demo: "ratio",
      lead: "decide the aspect ratio first, then compose. converting means re-flowing, never stretching.",
      rules: [
        { t: "square poster.", d: "1:1 at 1000x1000 or 3000x3000, 300 dpi." },
        { t: "portrait.", d: "4:5 feed posts, 9:16 stories." },
        { t: "landscape.", d: "16:9 slides and covers." },
        { t: "to portrait = recompose.", d: "stack the elements again. never stretch, never crop the text." }
      ]
    },
    {
      id: "clarity", num: "06", title: "clarity beats design", kicker: "readability", demo: "clarity",
      lead: "don't exchange clarity with design. if an effect hurts reading, the effect goes.",
      rules: [
        { t: "text on a busy photo gets a solid shape.", d: "a circle or rounded rectangle in paper, white or the shape color. not a faint overlay." },
        { t: "smallest text is 12px.", d: "10px labels were unreadable on screen. the scale is 12 / 15 / 24 / 38 and nothing is set below 12px: labels, captions, chart axes and tags included. check the smallest text by eye at real size." },
        { t: "button size follows the pointer and importance.", d: "the 44px tap rule is for touch only: phones 44-48px, desktop/mouse 32-40px. only the one primary action is a big solid button; secondary and utility actions (back, add, pager) are smaller, text-link or outline. a button never out-weighs the content beside it. check the same button at desktop width by eye, not only on the tap-target audit." },
        { t: "no coloured left-edge stripe.", d: "never mark a card, list row, callout or legend item with a coloured bar down its left side (border-left, inset box-shadow, pseudo-element stripe). it is the classic ai-slop tell and renders as ugly curved brackets on rounded rows. show a category colour with something that belongs to the content: a ring around the avatar, a swatch, the number or text colour, or leave it out." },
        { t: "no ghost buttons.", d: "a button is solid (the one primary action: solid primary fill, ink text) or a plain outline / text link (secondary). never a full-width translucent tinted slab with a faint border and coloured text: it is huge for what it does, low contrast, and reads as AI filler. size a button to its label (44-48px tall, 20-24px side padding), not to its container." },
        { t: "no mini label chips.", d: "no tiny uppercase pills or tags above a title or under it (\"DESIGN SYSTEM · V1\", \"UPDATED 2026-11-11\", \"14 CHAPTERS\", section kickers, status dots). they carry no information the reader needs and read as AI filler. a label stays only when the person must act on or tell things apart by it (a button, a real status in a data row, a name on a photo)." },
        { t: "one focal point.", d: "the eye knows where to start in under a second." },
        { t: "group related, separate unrelated.", d: "at least 2 spacing units between groups." },
        { t: "posters: look at every render.", d: "audit numbers are not enough. read the image after each change, never undo what he already approved, and keep poster details at least 6% of the width from every edge." },
        { t: "posters: check text over artwork.", d: "audit.js cannot see svg, gradients or texture behind text. run poster-check.js (margins, overflow, 32px gap to shapes) and px_contrast.py (real pixels behind each text box) on every take and every colour variant." },
        { t: "posters: texture, not shadow; angular, not round.", d: "grain, grit, stipple and halftone on flat shapes. no glows, drop shadows or fake-3d gradients. no divider lines. not every element a circle." },
        { t: "posters: title lockup, details, removals.", d: "small connector words (the) stay lowercase italic and tight to the key word; artwork never sits on text; cta lines are small with weight for emphasis; details are one left-aligned block at the poster margin; remove what viewers flag and swap illustrations for something simpler that fits; nothing clipped by the frame; run poster-check and px_contrast unasked." },
        { t: "theme switches are instant.", d: "no colour fades when light/dark toggles: add a class that sets transition none on everything, flip the theme, remove the class two frames later." },
        { t: "posters: photo-real method (2026-11-26).", d: "brief checklist first; real pexels photos with copy space; apple vision cut-outs (posters/tools/cutout.swift) matched in perspective, scale and light; three distinct vibes; flat type, two-tier verse; no pill behind the logo, no flat ribbon banners, no hover parallax; judge every render; ccf = christian, not catholic." },
        { t: "posters: emphasis follows meaning.", d: "the key word carries the weight (MAIN in The Main Event). caps with wide tracking (about .06em) is valid for details; long lines are centred or split in two." },
        { t: "posters: fixed layouts do not reflow.", d: "poster text gets white-space nowrap and explicit line breaks. check the carousel or preview at 1280, 430 and 360px: a word-per-line block is a defect." },
        { t: "posters: extend texture when shifting a layer.", d: "when a textured layer moves, extend its clip, rect and filter region past the shift so no edge shows bare." },
        { t: "posters: colour variants.", d: "build palettes as css variables on the art root (data-v), toggle them with swatch buttons, and run the contrast check on every variant. ask which to keep: weak palettes get dropped." },
        { t: "posters: deliverables.", d: "one hd png per take per colour (2160x2700 for 4:5), named <project>-<take>-<colour>.png, a download button per take that follows the selected colour, a copy in the Desktop folder. check the names match the swatches (zsh arrays start at 1)." },
        { t: "posters: still unless asked.", d: "no animation or parallax on the local preview page by default." },
        { t: "posters: preview controls hide, not disable.", d: "hide controls that cannot apply (no next on the last slide); never clip a swatch's selected ring." },
        { t: "posters: photo-real steps.", d: "photos from pexels: in chrome on pexels.com, fetch('/search/<q>/') and pull the ids from images.pexels.com/photos/<id>/; curl ?w=240 previews into a contact sheet, pick by eye, then curl ?auto=compress&cs=tinysrgb&w=2160. prefer copy space (dark bokeh, an empty flat-lay centre, a blank card). cut-outs: swiftc posters/tools/cutout.swift -o cutout && ./cutout in.jpg out.png (apple vision); fails on busy scenes; match perspective, scale and light or drop it. three takes, three vibes: dark photo + text on the dark side; the event printed on a real card (mix-blend-mode multiply); a bright flat lay with ink type." },
        { t: "posters: photo-real type and delivery.", d: "flat type, no foil or gloss. cinzel caps (org, key word, details) + playball script (title); the verse is two-tier (script line + gold caps key words). lockup white on dark photos, surface ink colour on light ones; no pill behind it. export with ?still=x at 2160x2700 via headless chrome, to the Desktop folder and the posters gallery; keep earlier simple versions when he asks." },
        { t: "no mid-line gaps.", d: "'taking students / to the next level', never 'taking      to the'." }
      ],
      dos: ["solid shape behind text on photos", "bold key words, regular rest", "ink on paper, light on primary or ink"],
      donts: ["text straight on a busy photo", "justified text with gaps", "shape color on white for small text", "mini pill chips (version, date, count, kicker) as decoration"]
    },
    {
      id: "contrast", num: "07", title: "contrast & accessibility", kicker: "access", demo: "contrast",
      lead: "contrast is how far apart two colors are in brightness. if people can't read it, it isn't design. every new palette gets checked, because the mood picks the colors now.",
      rules: [
        { t: "how it works.", d: "each color gets a relative luminance (0 = black, 1 = white, green counts most, blue least). ratio = (lighter + 0.05) / (darker + 0.05). it runs from 1:1 (identical) to 21:1 (black on white)." },
        { t: "the thresholds (WCAG).", d: "normal text >= 4.5:1. large text (>= 24px, or >= 19px bold) >= 3:1. icons, outlines and button edges >= 3:1. 7:1 is the AAA level, aim for it on long body text." },
        { t: "hue is not contrast.", d: "two colors can look different and still fail, e.g. mustard on white or light green on cream. judge brightness, not color. squint or desaturate to test." },
        { t: "never use color alone.", d: "errors, success and links also need a label, icon or underline. about 1 in 12 men can't tell red from green." },
        { t: "check every palette you pick.", d: "run each text/background pair of the chosen palette through the checker before building: ink on paper, light on primary, text on shape, accent on paper. if a pair fails, darken the darker color or lighten the lighter one, don't enlarge the text to dodge it. claude runs .claude/skills/charlie-design/contrast.py (local WCAG math, cross-checked with the WebAIM API) on every palette." },
        { t: "text on photos and gradients.", d: "measure against the worst spot behind the text, or put a solid shape behind it (see clarity)." },
        { t: "other readability basics.", d: "body >= 16px, line-height 1.4 or more, tap targets >= 44px, visible focus state, never rely on hover alone." }
      ],
      dos: ["check every text/background pair of the chosen palette", "darken or lighten a failing color", "label status with text or an icon too"],
      donts: ["light grey text on white", "color as the only signal", "bigger text to excuse a failing pair"]
    },
    {
      id: "shapes", num: "08", title: "shapes", kicker: "vocabulary", demo: "shapes",
      lead: "flat fills only. circles, rectangles, rounded rectangles. each has a job.",
      rules: [
        { t: "circles.", d: "big background elements (partly off-canvas), small dots as bullets, a filled circle as the background for short text." },
        { t: "squares / rectangles.", d: "parallel stripes, tables, flat color blocks behind text." },
        { t: "rounded rectangles.", d: "chat bubbles, buttons, text backgrounds, real status tags in data rows (never decorative chips). outline, shadow or glass follow the chosen shape style. keep one style per piece." },
        { t: "corner radii step by x 1.618.", d: "e.g. 8 / 13 / 21 / 34 px, plus full pill/circle. don't scatter 10/12/14." },
        { t: "shape style follows the mood.", d: "flat fills, outlined with a hard offset shadow (4px 4px 0 ink), soft rounded with a soft shadow, sharp with thin lines, or liquid glass. pick one and keep it consistent in the piece." },
        { t: "workshop signature details (playful, hand-made mood).", d: "ink outlines, name labels on subjects (only when they name someone), hand-drawn check / X / arrows, halftone dots, diagonal stripes, faint grid paper, tiny logo bottom-left." }
      ]
    },
    {
      id: "effects", num: "09", title: "effects", kicker: "texture", demo: "effects",
      lead: "one effect family per piece, on purpose.",
      rules: [
        { t: "clip mask.", d: "photo cut into a circle or blob." },
        { t: "parallax.", d: "a cut-out subject overlapping the heading." },
        { t: "grain.", d: "subtle noise over paper or dark photos." },
        { t: "paper design.", d: "torn-paper edges on photos." },
        { t: "glitch / neon.", d: "white + cyan + magenta offsets, or blurred outline text. black background only." },
        { t: "text designs.", d: "repeated text, outline, curved text. outline text = stroke + paint-order: stroke fill with the fill set to the background color, never a transparent fill: modern fonts have overlapping contours and a transparent fill shows them as stray lines inside the letters (check in Chrome). stroke width at least 3px." },
        { t: "gem glass (real 3d).", d: "a faceted object drawn as real rotating 3d on canvas (the app gem engine): a lathe profile with 10 sides, rings offset half a step so the surface is triangle facets, painter sort, diffuse + specular + twinkle. glass = faint fills plus only the outer lines (silhouette + ring outlines), never the inner triangle web. contents are a second lathe at 92% radius, one band per item. deep jewel tones, no near-white faces. list beside it in the same order, tap lights the band. see section 17 of the skill and JarFx in money/script.js." },
        { t: "gem jar: reading the data.", d: "tapping thin spinning bands is hard, arrows beside the jar were bad, dimming everything else hides the whole. what works: a list beside the jar in layer order (ring in the band colour, name, amount left); tapping a row or a band lights that band while the jar keeps spinning and the row shows its extra numbers; page the list 5 at a time (the jar still shows all); jumping to a band on another page switches the page." },
        { t: "gem jar: layout and pitfalls.", d: "flat inside its parent, not a card. jar left (about 5fr), list right (7fr), jar aligned to the top, stats (percent done, per month, empty by <month>) above the list. the colour mixer takes hex and [r,g,b]; the liquid cap ring uses the same half-step offset as the top side ring; scale = min(height/span, width/2.35) so it never clips; never gate the spin on os reduce-motion." },
        { t: "gem chibi character.", d: "the 3d character (option a). separate gem parts with small gaps, chunky 6-sided shard limbs, 10-sided lathe body and head with big facets, about 2 heads tall, no face by default. rendered with the gemfx shading (flat normals, diffuse + specular + twinkle). rig: root > air > flip > hips > spine > neck + shoulders, skeleton view on top. animations: idle x3, walk, run, jump, spin jump, double jump, hurt. code: .claude/skills/charlie-design/gem-chibi.js, skill section 19. rejected: orbiting shards, a heart gem in the chest, the bean body, auto-spin." },
        { t: "liquid glass (a second style).", d: "Apple-style translucent surfaces: backdrop blur (about 16-32px) + saturate, a white tint at 8-20% alpha, a 1px light inner border (white at 25-40%), a soft highlight on the top edge, and a gentle soft shadow. gradients and blur are allowed here, that is the point. needs something colorful behind it to refract. keep text contrast >= 4.5:1 (add a darker tint or solid fallback behind text). don't mix glass with the flat/ink-outline style in the same component." }
      ]
    },
    {
      id: "imagery", num: "10", title: "imagery", kicker: "images", demo: null,
      lead: "flat vectors in one palette, or real photos masked into shapes.",
      rules: [
        { t: "vectors", d: "flat, one palette (Canva Pro or vector stock)." },
        { t: "background photos", d: "from Pexels, color-matched to the theme." },
        { t: "photos get rounded corners or a mask", d: "never a default rectangle with a shadow." },
        { t: "no emoji decoration.", d: "emoji only if the content itself is an emoji." }
      ]
    },
    {
      id: "recipes", num: "11", title: "layout recipes", kicker: "patterns", demo: "recipes",
      lead: "start from a recipe, then bend it.",
      rules: [
        { t: "title slide.", d: "huge two-line title (lowercase if the mood suits), one plain subtitle line, one big circle partly off-canvas, tiny logo bottom-left." },
        { t: "section slide.", d: "full-bleed primary color, light title, 2-3 overlapping circles bottom-right." },
        { t: "do / don't.", d: "two equal samples, red X over the wrong one, check in the primary color over the right one." },
        { t: "content slide.", d: "one idea. heading with a highlighted word, a flat color block, one handwritten annotation." },
        { t: "photo grid.", d: "one big, the rest small, consistent gutters, one color-block tile." },
        { t: "poster (comic panel).", d: "grid paper, clipped panels with halftone or stripes, name pills, bordered rounded boxes for headline and date." }
      ]
    },
    {
      id: "web", num: "12", title: "web / ui translation", kicker: "code", demo: "web",
      lead: "mobile-first. the system as css.",
      rules: [
        { t: "buttons follow the shape style.", d: "playful: pill with 2px ink outline + hard offset shadow, hover shifts the offset. calm: soft filled. elegant: sharp, thin line. glass per the liquid glass rule." },
        { t: "cards follow the shape style.", d: "outlined, soft, thin-line or glass; never mix two styles in one piece." },
        { t: "16px side gutter", d: "no horizontal scroll at phone width." },
        { t: "color areas.", d: "primary and shape colors are the only large fills." }
      ]
    },
    {
      id: "app", num: "13", title: "app behaviour", kicker: "apps", demo: null,
      lead: "fixes charlie caught in the gif maker. check them on every app.",
      rules: [
        { t: "test the odd inputs.", d: "portrait source video (9:16, 1080x1920), very short clips, empty or cleared fields, a second drop while editing. the crop frame stays inside the video and the layout still balances." },
        { t: "small glyphs need breathing room.", d: "in an icon the glyph fills about 60% of the tile with clear colour all around, never touching the edge (tray icon: 62% wide, 50% tall)." },
        { t: "no dead helper text.", d: "don't explain what the ui already shows (no 'drag the amber window', no limit captions). show limits as live numbers: 5.0s / 12.8s max, est. file next to actual file." },
        { t: "step counters count only the steps inside the app.", d: "upload is not a step: after it the flow reads 1 of 3 \u00b7 timing, 2 of 3 \u00b7 crop, 3 of 3 \u00b7 export (bar 33 / 67 / 100%). visuals that help the current decision get the free room; tapping a preview opens it full screen (tap or esc to close)." },
        { t: "long work gets its own loading screen.", d: "rendering, exporting and uploading reuse the curtain in a render variant: the title becomes the action ('rendering'), a small frame mirrors what is being processed, a bar fills with a plain message and percent ('building your gif \u00b7 85%', 'done \u00b7 0.33 MB'), a beat at 100%, then it lifts onto the result. split it into coverIn(msg, render) and liftOut(). the last step's primary button is the action ('export gif'); on the result it becomes 'save gif'." },
        { t: "verify the output, not just the ui.", d: "an exported gif once had 100 identical frames: it looked fine, it just did not move. wait for requestVideoFrameCallback (registered before setting currentTime, with a timeout) and check consecutive frames differ. play rendered media from frames on a canvas, not an <img> gif. every generated file gets a content check: frame count, frames differ, size, dimensions." },
        { t: "every top-level constant is defined before first use.", d: "a $ helper used before its const broke a whole page once. after adding code, run the page and read the console." },
      ]
    },
    {
      id: "pptx", num: "14", title: "pptx & canva", kicker: "decks", demo: null,
      lead: "decks follow the same rules, plus a few file-format traps.",
      rules: [
        { t: "canvas.", d: "13.333 x 7.5 in, background = the chosen paper colour, 12-col grid with 0.9in side margins, text boxes on the same left edge." },
        { t: "fonts.", d: "use the chosen display font only if it is installed on charlie's pc (else Outfit); powerpoint falls back to calibri, so say so." },
        { t: "no shadows.", d: "shape.shadow.inherit = False is not enough in libreoffice: also delete the shape's p:style element (el.remove(el.find(qn('p:style')))). no outline except the 2px ink outline where the style calls for it." },
        { t: "list rows.", d: "divider, dot and text in one cell; the dot centred on the text box's middle; >= 0.1in between divider and 2-line text. heading boxes end before the next column starts. text over a circle only at >= 3:1 (4.5:1 small)." },
        { t: "verify by rendering.", d: "soffice --headless --convert-to pdf, then look at it before delivering." },
      ]
    },
    {
      id: "code", num: "15", title: "reusable code", kicker: "pieces", demo: "code",
      lead: "pieces charlie likes. copy them, don't rebuild them.",
      rules: [
        { t: "loading curtain.", d: "reference: gif-maker/index.html (#curtain, async function go). always the web animations api, which ignores the os reduce-motion that is on on charlie's pc. inner pieces rise 16px + fade, .5s, 60ms stagger." },
        { t: "phone = steps, not scrolling.", d: "below 1024px the app fits 100dvh with no page scroll: one step at a time, bottom bar with progress + label ('2 of 4 \u00b7 crop') then back / next (equal columns, nowrap, 56px). step change: out 32px + fade 180ms, in from the other side 360ms. every step fits at 430x800 and 412x780." },
        { t: "pwa icon kit.", d: "a small pil script (gif-maker/icons/make_icons.py) makes the set; the app's subject on the paper or dark tile + one accent ring, flat, two colours. add manifest.webmanifest and a small network-first service worker." },
      ]
    }
  ],

  css: `:root{
  /* fill the palette from the mood */
  --paper:/*bg*/; --ink:/*text*/; --primary:/*brand*/; --shape:/*big shapes*/; --accent:/*spice*/; --on-dark:#fff;
  --step-0:1rem; --step-1:1.618rem; --step-2:2.618rem; --step-3:4.236rem; --step-4:6.854rem;
  --u:.5rem;
  --font:/*by role*/, system-ui, sans-serif; --accent-font:/*optional*/;
}
html{zoom:.8} /* house density: 100% looks like 80% */
body{background:var(--paper);color:var(--ink);font:400 var(--step-0)/1.4 var(--font)}
h1,h2{font-weight:700;line-height:.95;letter-spacing:-.01em}
.label{font:700 .75rem var(--font);letter-spacing:.25em;text-transform:uppercase}
.hl{background:var(--shape);padding:0 .2em}
.pill{border:2px solid var(--ink);border-radius:999px;padding:.2em .8em;background:var(--paper)}
.btn{border:2px solid var(--ink);border-radius:999px;background:var(--shape);box-shadow:4px 4px 0 var(--ink)}
.btn:hover{transform:translate(2px,2px);box-shadow:2px 2px 0 var(--ink)}`,


  code: [
    { name: "curtain html", code: `<div id="curtain"><div class="cw"><strong>name <span>app</span></strong><div class="cbar"><i id="cbarI"></i></div><small id="cmsg">loading</small></div></div>` },
    { name: "curtain css", code: `#curtain{position:fixed;inset:0;z-index:100;background:var(--primary);color:var(--paper);display:flex;align-items:center;justify-content:center;transform:translateY(101%);pointer-events:none;border-radius:50% 50% 0 0 / 96px 96px 0 0}` },
    { name: "curtain js", code: `async function go(fn, msg){            // 1 cover  2 swap screens  3 loader  4 lift away
  await c.animate([{transform:'translateY(101%)'},{transform:'translateY(0)'}],{duration:520,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'}).finished
  fn(); bar.animate([{width:'0%'},{width:'100%'}],{duration:700,fill:'forwards'}); await wait(780); playIntro()
  await c.animate([{transform:'translateY(0)'},{transform:'translateY(-101%)'}],{duration:600,easing:'cubic-bezier(.7,0,.2,1)',fill:'forwards'}).finished
  c.getAnimations().forEach(a=>a.cancel())   // reset to translateY(101%)
}` },
    { name: "phone bottom bar", code: `@media(max-width:1023.98px){
  .app{height:100dvh;display:flex;flex-direction:column}
  .steps{flex:1;min-height:0}          /* one .step visible at a time */
  .bar{flex:none;padding:16px}         /* part of the layout, never position:fixed over content */
  .bar .nav{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .bar button{height:56px;white-space:nowrap}
}` },
    { name: "pwa icon set", code: `icon-192.png        any       rounded
icon-512.png        any       rounded
icon-512-mask.png   maskable  full bleed, content in the central 80%
apple-touch-icon    180       full bleed (ios rounds it)
favicon.svg + .ico            simplified: no thin ring, main shape bigger
manifest.webmanifest  name, short_name, start_url ./
                      display standalone, background + theme = paper` }
  ],
  recipes: [
    { name: "title", bg: "paper", html: "<b class=big>my <i>story</i></b><span class=c></span><span class=tag>label</span>" },
    { name: "section", bg: "green", html: "<b class=mid>section</b><span class=c2></span><span class=c3></span>" },
    { name: "do / don't", bg: "paper", html: "<span class=x>✗</span><span class=ok>✓</span><span class=bl></span><span class=bl2></span>" },
    { name: "content", bg: "paper", html: "<b class=mid>a <i>point</i></b><span class=blk></span><em>note!</em>" },
    { name: "photo grid", bg: "paper", html: "<span class=g1></span><span class=g2></span><span class=g3></span><span class=g4></span>" },
    { name: "list", bg: "paper", html: "<span class=ln></span><span class=ln></span><span class=ln></span><span class=ln></span>" }
  ],

  checklist: [
    "asked the mood; stated palette + fonts + shape style in one line; not the workshop sample unless fitting",
    "background is the chosen paper (or primary/ink on purpose), not default white or grey",
    "one chosen palette from the mood or subject: <= 4 colors + ink, each with a role",
    "<= 2 font families picked by role; headings bold and tight",
    "font sizes AND corner radii follow x1.618; clear BIG vs smol; <= 3 sizes per layout",
    "text centered in its containers; every gap on the 8px unit and equal for equal elements; no split phrases; nothing collides",
    "contrast.py run on the chosen palette, no failing pair; contrast >= 3:1 large / 4.5:1 small; text on photos has a solid shape behind it",
    "shapes are flat, or deliberately liquid glass (never half and half); no emoji decoration",
    "one focal point; one handwritten accent at most; plenty of white space; no decorative mini label chips (eyebrow, version, date, count)",
    "balanced: side-by-side panels share one height, weight is even across columns, cards are compact, the group is centred with equal margin above and below",
    "looks designed for this subject and mood, one consistent shape style. if it looks like a template or the last piece, redo it",
    "screen changes are real animations (curved curtain + loader + rise), driven by the web animations api, not gated on reduce-motion; buttons show progress",
    "verified in Claude in Chrome before delivering (every web design job): JS spacing audit, real screenshots of each section, 390px mobile check; fix, re-check, then report",
    "judge it before showing it: does anything look awkward? weird? is it good from a UI/UX perspective? does it satisfy the brief checklist? fix fails, re-render, and report per take what passes, what was fixed, what is still weak",
    "tlw options match the real thing: copy/load real CSS, fonts, icons, portraits, surrounding controls and proportions from the live app/game — never simplified placeholders or vibe mockups",
    "procedural illustration, SVG and 3D craft: fine 14x5 faceted skies (4-7% jitter), 5-lobe foreground corner foliage, arched architectural openings and flagstones, zero-black-outline multi-facet SVG portraits/badges with catchlights (no stroked pawns), soft cast shadows, real codebase landmarks, unobstructed copy space; project multi-object 3D lathe worlds large (~80% tile fill) on open card surfaces",
    "tlw editorial branding, variety and hygiene: gallery-contrast backdrop + 61px/38px italic hierarchy + solid primary Pick pills (never outlines, never 2-line wrap); warm gold/primary active tile highlights on light cards (never black strips); never ellipsis-truncate short card titles in narrow slices (stack 2 words cleanly); true structural variety across A/B/C; equalize heights on an outer borderless stage; compact ~350-600 line data-driven code; container-qualified child button rules (.brC .brDone) and class-scoped SVGs; min-width:0 + @container (max-width:480px) compact pass so 430px never clips + all 3 viewport modes for landscape games (desktop, 430px upright, 932x430 sideways) + themed tlwPanel; cap confidence at 6/10 if unviewed",
    "iterating: revamp means refine (keep what he likes, one change at a time, show Before); decorations look placed with shape, shadow and purpose, never sprinkled dots; balance by mirroring and aligning to the logo or title; optical space around text including the last character; font round (6-8 faces incl. cursive, current as reference) after the layout is approved",
    "Elevate / paper-cut style only: faceted figures (no circle heads), one silhouette colour per group, one bold accent sweep instead of small ornaments, one-line caption + greeting + one hashtag"
  ],

  extend: [
    "tell Claude: \"add a rule to charlie-design: <your rule>\"",
    "Claude edits this file (system-data.js) and .claude/skills/charlie-design/SKILL.md together",
    "new live demo? add a renderer to DEMOS in index.html and set demo: 'name' on the section",
    "commit + push; GitHub Pages updates /design-system/ automatically"
  ]
};

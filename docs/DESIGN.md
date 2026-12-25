# Precinct Noir: design

How the game looks and why. The code is `web/src/index.css` (tokens at the top), the components in
`web/src/components/`, and the drawn artwork in `web/src/portraits/`. Keep new screens inside this system.
Before adding something, check whether it is paper, ink or a stamp (see the principles below).

## 1. Subject
A city precinct at night in the 1940s: case files, the line-up wall, rubber stamps, typewriters, light
through venetian blinds. Players are friends in a living room with a TV and their phones, so the
screens must read from across a room in English and Russian.

## 2. Principles
1. **Paper and night.** Records are manila paper with typed text: the room code, forms, and the suspect
   cards. Behind them is the evidence wall, lit only through venetian blinds.
2. **Status is stamped, not badged.** VIP, "case closed" and results are rubber-stamp marks, slightly
   rotated, with an ink texture. Don't add pill badges.
3. **One loud element per screen.** On the board screen it is the stamped room code; everything else
   stays quiet. In the game (M5) it will be the board itself.
4. **Structure carries meaning.** The line-up's placard numbers are the join order, which decides who
   plays. Lines are the height chart players stand on. Don't add numbering or rules that encode nothing.
5. **Motion answers something.** The code lands like a stamp, and a new player slides into the line-up.
   Nothing else moves on its own, and `prefers-reduced-motion` turns all of it off.

## 3. Tokens
| Token | Value | Use |
|---|---|---|
| `--ink` | `#141a24` | background: blue-black night, not neutral black |
| `--ink-raised` | `#1d2533` | inputs and panels on ink |
| `--smoke` / `--smoke-light` | `#3a4250` / `#9aa1ac` | borders / secondary text |
| `--fog` | `#dde1e6` | text on ink |
| `--manila` / `--manila-back` | `#e2cf9e` / `#d2bb83` | folder front and back panels, placards |
| `--ribbon` | `#2a241c` | typed text and buttons on manila |
| `--stamp-red` | `#b0262c` (`#ff9ea2` on ink) | the room-code stamp, kills, destructive actions |
| `--evidence-blue` | `#2e5e8e` (`#9cc0e6` on ink) | connection notices, and exonerated suspects in M5 |
| `--brass` | `#b8945a` (`#dcbb80` light) | primary buttons, focus ring, VIP |
| `--card-aspect` | `1.28` | every suspect card's height over its width: one shape for all cards, whatever the name |
| `--card-tilt-max` | `3deg` | the most a card on the board leans either way (owner's request, 2026-12-25). Change it here; `0deg` lays every card straight |
| `--agency-0`…`--agency-3` | `#a98bd1` `#b7bec8` `#6fc2b4` `#e08a6a` | The rules pages' pictures of Spy Ring. In a game an agency's colour is its family of seat colours (`game/spyRing/colors.ts`, below); always with the code name, never colour alone |

The game is dark-only on purpose: it is played in living rooms and on TVs.

## 4. Type
| Family | Role |
|---|---|
| **Sofia Sans Extra Condensed** (variable) | display: names in the line-up, headings, the room code. Tall and condensed, so it reads at 10 feet |
| **Sofia Sans** (variable) | interface text and buttons (same family voice) |
| **Cousine** | only text typed on paper: form inputs, the join address, placard numbers. Never labels |

- All three are self-hosted (`@fontsource`) and cover Cyrillic.
- Vite must not inline them as `data:` URIs, because the CSP's `font-src 'self'` blocks them; see
  `build.assetsInlineLimit` in `web/vite.config.ts`.
- Sizes come from a 1.25 modular scale that grows with the viewport (`--step--1` … `--step-4`).
- Sentence case everywhere. Uppercase appears only inside stamps and in the room code.

## 5. The evidence wall and the folders
- **The wall** (`portraits/wall.ts`, `components/EvidenceWall.tsx`) sits behind every screen: a charcoal
  corkboard in a dark office.
  - **What hangs on it:** twelve suspect index cards around the edges, a made-up district map in the middle,
    newspaper clippings, polaroids, a fingerprint card and red string.
  - **Signs it shares with the game:** a red X marks a killed suspect, and a blue "cleared" stamp one who
    was ruled out.
  - **Light:** venetian-blind light over everything, and a vignette.
  - **Deterministic:** the same twelve suspects on every device.
- **How it's drawn:** one SVG built in about 1 ms, shown as a `data:` image, so the browser rasterises it
  once off the main thread. Fonts inside it are system fonts (Georgia, Courier New), because images can't
  load web fonts.
- **Readability:**
  - On the home page and the TV the wall shows at 78% brightness. A shadow pool sits behind the home title,
    and a dark `.slate` sits behind the TV's line-up.
  - On phones and plain pages it is dimmed to 36% and blurred, so text can sit straight on it.
- **Version line** (`.version`): "Version 0.1.0 · 1e96502" (or "Development build") in small typed grey, under the
  home folders and at the foot of the TV lobby's slate. Nowhere during a game.
- **Home page:** the Host and Join folders sit side by side at the same size, with their buttons lined up
  along the bottom; stacked on a phone, each is as tall as what it holds. The page never scrolls sideways
  (the title's shadow pool is clipped).
  - **The folders show whole on the first screen.** The title and tagline size to the screen's height as
    well as its width (`min(step-4, 11vh)`), and phones get a smaller title, tagline and game name. Side by
    side, both folders fit on every screen from an iPad sideways up; on a phone, the Host folder does, and
    Join is a short scroll away. Only a phone on its side is too short for a folder.
  - **Game picker** (`.game-pick`, in the Host folder): a field inked on the sheet with the game, its player
    count and an "All games" note, and what the game is about under it. It pulls a **top-secret page** out
    of the folder (`.secret`, a modal dialog): a typed sheet with a paperclip and a red "Top secret"
    stamp, one entry per game with its name, player count and what it's about.
    - The chosen game gets a big red "Chosen" rubber stamp, like "Top secret" (no tint behind it). A game
      that can be chosen has a Choose button that covers its whole entry, so a press anywhere on it
      chooses, with a faint shade on hover. The games still being built are in light grey with a plain
      typed "Coming later" note, and nothing on them can be pressed.
    - Wide screens (60 rem and up) get two columns of games, so the page fits without scrolling; narrow
      ones get one column. A page taller than the screen gets a second Close at its end, measured live (it
      changes when the screen turns).
    - It opens at its top with the focus on the page, keeps the focus inside, and goes back into the folder
      with Close, Escape or a press beside it; the focus returns to the field. It slides up out of the
      folder unless motion is reduced.
    - Until the server has listed its games, the field can't be pressed and the room opens in the default game.
- **Folders** (`.folder`) look like real manila folders:
  - the taller back panel carries the tab, with a typed label stuck on it;
  - two typed sheets peek out;
  - the front panel has a thumb cut, a paperclip and a fine fibre texture.
  - Content goes in `.folder__front`.
- **Everything is our own.** The look takes its mood from noir evidence boards in general. Never copy
  another game's characters, card templates, title lettering or layouts.

## 6. Suspect portraits
**Pictures first.** A suspect's face is a picture file when there is one: a hand-drawn noir graphic-novel
portrait in black ink on paper, square, in `portraits/images/` named by id (`7.webp`). `portraits/photos.ts`
finds them at build time; cards use the file's URL, and the wall (an SVG shown as an image, which can't
load files) embeds its suspects' pictures as data URIs and appears once they've loaded.
[PORTRAITS.md](PORTRAITS.md) is the brief, with a prompt for each suspect.

**The pictures in the repo today** are exported from the drawing below (Chrome, the top 512×512 square,
WebP), so the game already shows static pictures in this style. Hand-made pictures replace them file by
file.

**The drawing.** `portraits/portrait.ts` draws each suspect as an original black-and-white bust (SVG,
200×250): ink line and a deep grey wash, between the old bold-ink look and a soft pencil study.
- **Line and wash:** dark hair, hats and coats keep a thin ink edge and fill with a deep wash (`WASH`), so
  they read nearly black but still show their shape.
- **Wall:** plain grey with no tint and no pattern, lit from the suspect's lit side.
- **Hair under hats:** under a hat that covers the crown, hair is clipped to below the brim
  (`-underhat`); under a headscarf or a turban there is no hair at all.
- **Props that sit where they should:**
  - Glasses are one drawing mirrored on both eyes: the same ink frame, a faint glass tint, a bridge and an arm
    to each ear (`glasses()`).
  - Earrings are ink on both ears, except under hair that covers the far ear.
  - Mutton chops sit in front of the ears.
- **Facial hair with texture:** a full beard has a ragged edge of locks, strands falling toward the chin, the
  far side in shadow and a moustache (`beard()`). Stubble covers both sides of the jaw and stays inside the face.
- **Hair with locks:** messy and wild hair are built from irregular locks (`locks()`) rather than spikes or
  balls. Short hair under a cap shows only at the temples, inside the head's outline.
- **A close portrait:** the figure is drawn 1.22× larger about the face (`FRAME_SCALE`), so the head fills
  about half the frame and sits in its top square, with the shoulders cropped below. Board cards can show
  just that top square. Tall hats (top hat, chef's toque) are kept short enough to stay in the frame.
- **Drawn like a person:**
  - **Proportions:** eyes at mid-head and about one eye-width apart, the nose base halfway from the eyes to
    the chin, the mouth a third of the way on.
  - **Head:** temple, cheekbone, jaw angle and chin, rather than an oval.
  - **Eyes:** almond lids, a grey iris tucked under the upper lid with a catchlight, a lid crease and a faint
    lower lid. Women get a lash flick, and older faces bags under the eyes.
  - **Brows:** thick at the inner end, tapering to a fine tail.
  - **Nose:** a shadow-side bridge line, the wings, the underside of the tip and two nostrils.
  - **Mouth:** an upper lip with a cupid's bow. Men's lips are lightly washed; women's are filled in grey.
  - **Ears:** set from the brow to the nose base, with the rim's inner curve.
  - **Age:** grown men get faint lines from nose to mouth; older faces get crow's feet and a lined brow.
- **Lighting:** from one side, laid in by planes. Soft grey (`SHADE`) covers:
  - the far side of the face, turning away;
  - the eye sockets;
  - beside and under the nose, and under the lower lip;
  - under the chin, and under a hat brim.

  The head's outline is thin on the lit side and heavier on the shadow side.
- **Ink feel:** a light displacement filter wobbles the lines, and faint grain sits on top.
- **One look per job (`KITS`):** the suspect's archetype picks the hat, hair, clothes, facial hair and
  props. Their id varies the face: proportions, which side is lit, jaw and chin.
- **Deterministic:** a suspect looks the same everywhere (wall, board cards), with no randomness outside the
  seeded generator.
- **Adding a suspect:** give the new archetype a kit. Tests fail when an archetype has none, or when any
  part produces invalid SVG.
- **Using them:** `portraitUri(suspect)` gives an `<img>` source. `portraitSvg(suspect, prefix, attrs)`
  nests one inside another SVG, keeping its ids under the prefix.

## 7. The game board (Shadow Duel)
- **Suspect cards** (`game/SuspectCard.tsx`) are index cards: the portrait cropped to its top square
  (the face and shoulders, as big as the card allows), a file number in the corner, and the name in
  the condensed display face.
  - **Every card is the same shape** (`aspect-ratio: 1 / var(--card-aspect)`), so all cards on a board are
    the same size: the name row takes what the portrait leaves, and the card never grows or shrinks to fit
    a name.
  - **The whole name always shows.** The card is a size container, and a long name shrinks to the
    card's width (`--chars` is its length) instead of being cut off with an ellipsis. It never outgrows
    the name row (at most `20cqi`).
  - **Marks:** a dead suspect goes grey under a red grease-pencil X with the name struck through. A
    cleared suspect gets a "Cleared" stamp: solid blue on an opaque paper label with a paper margin,
    so it reads over the darkest portrait, sized to fit the card in either language.
  - **Lit in brass:** what can be picked right now; everything else on the board fades back.
  - **Red ring:** what you chose. **Blue glow:** your own identity, only while you hold your file open.
- **The board** (`game/Board.tsx`) is a grid keyed by suspect id. After a shift or a collapse each card
  glides from where it was, and a card that wrapped around slides in from the edge. Reduced motion
  turns this off.
- **Cards lean like cards dealt on a table** (TV and watch page only). Each card leans by its own
  `--tilt` (−1 to 1, from the suspect's id, `game/tilt.ts`) times `--card-tilt-max`, so a card keeps its
  lean wherever it moves, on every screen. The lean sits on `.board__card` inside the cell, and the cell
  glides, so a shift never fights it.
  - **They never touch.** The card is drawn `--card-fit` of its cell's width and the cell is
    `--cell-ratio` as tall as it is wide (both worked out on `.board` from the two tokens), so a card
    leaning by the most still fits its cell and the grid gap always shows between cards.
  - The observer's name tags and dots, the focus frame and the Hit List crosshair lean with the card;
    the Spy Ring area frame, row and column numbers and shift arrows stay on the grid.
  - **Players' own boards stay straight** (`.board--phone`), and a toggle with two cards in the TV's and
    the watch page's masthead lays the cards straight on that device (remembered per device,
    `game/tiltSetting.ts`; `.board[data-straight]`).
- **TV:** the board on the left, on its own dark slate so the cards read cleanly against the wall. It
  is as tall as the screen allows between the masthead and the overscan margin, with row and column
  numbers that match the case log ("row 3"). The line that moved last is highlighted. On the right, on
  a second slate:
  - who plays which side, with the player to move marked;
  - the turn, and the kill tally in strokes of five;
  - what's happening ("Ann to move."), and the case log, newest first.
  - At the end, the verdict stamp, who won and why, and everyone's real identity and hand. The case
    log steps aside then, so the panel stays on screen.
- **Phone, the player's turn: a tab, then a target, then confirm.**
  - **Tabs** list the side's actions: Kill, Disguise, Shift, Collapse for the killer; Accuse, Clear a
    suspect, Shift, Collapse for the inspector. You can switch at any time, and switching starts that
    action afresh, so there's no Cancel.
  - The open tab says what the action does and when it's possible ("a suspect in one of the eight tiles
    around you"), and the board shows it at once: lit targets, or shift arrows on every edge.
  - **A tab that can't be used now** has a dotted underline and says why, from facts the player can
    already see: not on the first move, no one alive next to you, the deck is empty, or the city
    doesn't qualify for a collapse yet.
  - **A turn opens on Shift.** Targets light up only on Kill or Accuse: lighting them all the time
    would show your neighbours, and so roughly where you stand, to anyone glancing at the phone. The
    killer's opening kill is the exception, being the only move.
  - Every move ends with a confirm button that names it ("Kill Dorothy", "Shift row 2 right").
  - **When a round ends,** the screen scrolls up to the verdict (instantly under reduced motion): the
    last move may have been made far down the board, and a laptop shows only part of it.
  - **Collapse:** the way (by rows or by columns) is chosen in the tab. A line with a single body picks
    itself; you tap a body only where a line has several. Collapsing again is its own small decision,
    with Collapse again and Stop and no tabs.
  - **Drawn cards** (the inspector's identity, the card to clear) show as a 2×2 pick, with a switch
    to "In the city", where the same cards are lit. A choice made on either shows on both. A card whose
    suspect is dead keeps its X; one who has left the city shows among the cards only.
- **The player's file** is a slim strip below the board and the turn's actions (your side, and "Hold to look"). It holds
  the secrets: identity and evidence in hand.
  - Pressed and held (or Space/Enter held), it opens over the whole screen: the identity card, the
    evidence cards, and the city. It closes on release.
  - In that city your own tile has a solid blue outline and your evidence a dashed dark one, so they
    differ by shape too. The labels "You are" and "Evidence in your hand" carry the same two marks as
    a key.
  - Any number of evidence cards fits: up to four in a row, then more rows. The city takes the
    height that's left.
  - On a wide landscape screen (a laptop) the open file is a spread: you and your evidence on the
    left, the city as tall as the screen on the right.
  - The open file is part of the strip, so the finger holding it never leaves it.
  - The game's own board never marks your tile, even while the file is open.
  - Private draws never appear in the phone's visible case log.
- **Help:** a "What can I do now?" list of your role's actions, and the "How to play" walkthrough.

### 7a. Spy Ring
- **The board** reuses Shadow Duel's city, case log, deck and discard. Beside it, one line per side: the
  agency's colour bar and code name (or just the spy's name in a free-for-all), its members (the one
  moving is marked), trophies as tally strokes towards the goal, and the caught suspects' names.
- **An interrogation** frames the whole 3×3 area around the suspect as one bright, glowing yellow rectangle
  (owner's request: bright enough to see from the sofa), gives the suspect asked about a thinner frame of its
  own in off-white, and puts
  "Hand up" by each spy who raised one. It stays 8 seconds, or until the next move; the case log keeps it.
- **The phone** is Shadow Duel's layout. The file says "You are a spy" or "Agent of <agency>" and lists
  your partners (their identities only with `teamsShareIdentities`). The tabs are Catch, Interrogate,
  Shift and Collapse; it opens on Shift, so nothing lights up until the player picks an action.

### 7b. The Hit List
- **The board** reuses Shadow Duel's city, seats, case log, deck and discard. The current target's tile
  wears a red crosshair (a ring and a cross, so it doesn't rely on colour), on the TV and on the phones.
- **The list strip** beside the board: the target face up, the face-down cards still to come as card
  backs with a count, and the crossed-off names struck through. Nobody sees the face-down names there.
- **The phone** is Shadow Duel's layout. The Hitman's tabs are Kill, Escape, Shift and Collapse; the
  Sleuth's are Expose, Clear a suspect, Shift and Collapse. With `hitListVisibleToHitman`, the
  face-down names appear only in the Hitman's held-open file.

### 7d. Cat Burglar
- **The board** reuses Shadow Duel's city, seats, case log, deck and discard (owner's pick from the mockups,
  2026-12-25). Each suspect who still has their treasure carries a small gold money bag with `$` in the card's
  top-right corner (`.board__treasure`); it is not round, so it never looks like an observer's dot (bottom right),
  and it moves down when an observer's name tag takes the corner.
- **A uniformed officer** wears a navy "Police" ribbon piped in brass across the card's top-left corner
  (`.board__ribbon`, sized by the card's width), and nothing else: a shield badge went with it at first and was dropped. The
  owner tried a navy frame first and chose the ribbon (2026-12-25): the card keeps its size, nothing reaches the
  neighbours, and it can't be mistaken for the light-blue "this is you" frame. The plainclothes officer is never marked on the board; only the Chief's file and the observers' File tab name them.
- **The haul** in the folder: "3 of 25" and a row of 25 bags, the stolen ones as empty outlines; with match play,
  a line says which game this is and, in the second, the first game's haul.
- **The phone** is Shadow Duel's layout. The Thief's tabs are Steal, Disguise and Shift; the Chief's are Accuse,
  Swear in and Shift. Choosing the plainclothes officer or the identity, sending an officer home and the free grab
  are decisions with their own prompt. A correct arrest sounds a slam and a stamp, not a shot: nobody dies here.

### 7c. Observers
- **The watch page** (`/watch/CODE`, `screens/ObserverScreen.tsx`) is watched from a PC or a TV, so it is one
  screen that doesn't scroll (owner's request, 2026-12-25): the mode's own TV board on the left, with a name
  tag in the player's colour on the card each player is hiding as, and a case folder on the right
  (`game/observer/ObserverFolder.tsx`).
  The folder has three manila tabs: **Game** (the TV's own side: turn, case log, teams), **View** (the "Where
  could they be" switch and whose eyes to look through; the tab reads "View: Ann" while a lens is on) and
  **File** ("The whole truth", `game/observer/XrayFile.tsx`: the hit list face down, the next three deck cards,
  and every line told in private, each labelled "To Ann"; who each player hides as and their hand are on
  their notes, below). The sheet is a typed document clipped in the folder: off-white paper with ink on it
  (the TV's light colours are re-inked by swapping the light tokens inside `.case-folder__sheet`), and it
  scrolls inside the folder. Below 900 px the board and the folder stack and the page scrolls.
- **Nobody is watched in secret:** while an observer is connected, every room screen (TV, phones, the watch
  page itself) shows a red "👁 1 observer watching" stamp in the masthead.
- **The VIP's switch** is in the house rules, with the watch address once it's on. During a game the VIP gets
  a "Send observers away" button (tap twice) in the bar.
- **Through each player's eyes** (owner's request, `game/observer/Leads.tsx`): buttons on the View tab, "The whole
  truth" and "Through Ann's eyes" for every player. A player's tab draws the board from that player's own
  projection, tags only their card, marks their card and hand as their phone does, only their note shows
  their secrets, and the File tab becomes "What Ann knows": only the lines told to them (or their agency).
- **Where could they be** (a switch, off by default): the suspects each player can't yet rule out as each other
  player, worked out by the engine (`Leads`) from the case log and the player's own cards. In a player's tab
  it's what that player knows; with the whole truth, for each player, every card at least one rival can't rule
  out yet (partners don't count). Each player's colour is a dot on every card they could be on, bottom right
  above the name strip; the key is a row of sticky notes on the View tab under the switch, one per player in their
  colour ("Ann / 7 places"), slightly askew like real notes.
- **The players' notes** run down the folder's left edge, as on the TV, whatever the tab; on a phone they
  sit in a row above the sheet. Each note carries that player's secrets in small type: a little spy before
  who they hide as, a fan of cards before their hand (the words stay for screen readers; owner's request,
  2026-12-25). So the File tab keeps only the hidden list, the next three cards of the deck and the private
  lines. A note buried in the pile comes to the front under the pointer or on keyboard focus. Colours are
  never the only cue: stickers carry names, and each dot group is labelled with the names. (The owner tried "fade the rest" as
  well and chose dots, 2026-12-25.)

## 8. How to play
- **Pages** (`game/guides.ts`): each mode has its own walkthrough pages, in our own words. A page has a
  title, a few sentences and, optionally, a small picture of the city: you, your neighbours, a body, a
  row on the move.
  - **Every mark is a colour and a sign:** the killer a red square with the role's initial (K / У), the
    inspector a blue one (I / И), you a blue "You", a body a dark square with a red ✕, a cleared suspect a
    light blue ✓, a row on the move brass arrows, your neighbours brass. The signs scale with the
    picture, so they read on the TV.
  - **A key under each picture** (the owner asked for a legend) names only the marks that picture uses.
    Picture and key are hidden from screen readers; the page's text says the same.
- **Where it shows:**
  - On any phone, from the lobby or during a game.
  - On the TV, when the VIP presses "Show on the board": the board shows a folder with the VIP's
    current page and follows it as they page through. Everyone else's phone says so.
- **Typed sheets in a case file** (`game/PaperStack.tsx`, `game/paper.css`; the owner's request): the pages
  are off-white typed sheets with a red margin rule, held by a steel fastener at the top of an open manila
  file whose tab names the game.
  - **A page turns like paper** (`Curl`, 0.8 s): its bottom edge lifts toward you and rolls up to the
    fastener, showing the back of the sheet (plain paper, the margin rule faintly through it) and casting
    a shadow on the page beneath, then goes over the top and fades out of sight. Going back unrolls the
    page down again. The sheet is drawn as 32 bands hinged one below the other; a fold 10 bands deep
    travels up the sheet, bending each hinge as it passes, with light catching the top of the bend.
    The sheets still to read show their edges under the top one, so the stack thins as you go.
  - **Every sheet is the same size,** as tall as the longest page (invisible copies of all the pages sit
    under the top one and hold the room), so the file keeps still while the pages turn, on the TV too.
  - Turn by swiping the sheet sideways, with the arrow or Page keys, or with Back and Next. A hint under
    the file says so.
  - On a phone, Back, Next, "Show on the board" and Close sit in the bar at the bottom of the screen,
    where the game's own buttons go, so they never fall below the fold. While the rules are open they
    take the place of the lobby's or the game's bar.
  - On the TV the sheet is wide, with the picture beside the text, and follows the VIP's page with the
    same turn.
  - Reduced motion: the page changes without the turn.
- **Adding a mode:** give it pages in `GUIDES` and texts under `guide.<mode>` in both languages. Tests
  fail when any page lacks a text.

## 8a. Sound
- **Synthesised, nothing downloaded** (`web/src/sound/sound.ts`, the Web Audio API), so the CSP stays as it
  is: a typewriter key, a rubber stamp, a page turning forward or back, and a folder opening.
- **Where:** the home screen types a key for each letter of a room code and stamps the Host and Join
  choices; the rules open with the folder and turn with the paper.
- **The speaker in the masthead** opens a slip of paper with a slider for the effects and, on the
  screens that play music, one for the music (`components/SoundMenu.tsx`, `sound/levels.ts`). Each
  goes from 0 to 100 and has its own mute that keeps the level for later; both are remembered per
  device. At 70 (the start) a channel plays as mixed, at 100 about twice as loud; a limiter keeps the
  loudest moments from clipping. Moving the effects slider answers with a key's click, so you hear the
  level. The speaker shows a cross when nothing on the screen can be heard. Browsers only start sound
  after a first tap, so nothing plays on arrival.
- **The language** is a dropdown too (`components/LanguageMenu.tsx`): the masthead shows the code (EN,
  RU) and a caret; the slip lists each language by its own name, the one in use checked in stamp red.
  Arrow keys, Home and End move through it; Escape, a tap elsewhere or tabbing away closes it.
- **Music** (`web/src/sound/music.ts`, owner's request): a slow minor-key jazz loop written for this game and
  played live by the browser. A walking upright bass, brushes and a ride cymbal, soft piano chords, and a
  muted trumpet phrase every other time round, so it doesn't wear (eight bars at 66 bpm, about 29 s).
  - **Only the board and the home screen play it**: phones in a room stay quiet, since ten phones out
    of step would be noise, and their sound slip has the effects slider only. The music keeps playing
    when the home screen hands over to the board.
  - **It sits under the game:** about 15 dB below the game sounds, and it steps back further for a
    moment under a shot, a slam, the city closing up or the closing sting.
- **Game sounds** (`game/sounds.ts`): each public event of a game has one: the room's stamp when a game
  starts, a revolver shot for a kill, a fist on the desk for an accusation, a filing drawer for a shift,
  a rumble when the city closes up, a coat for a disguise, cards dealt when drawing, a stamp when a
  suspect is cleared, the station clock for a nudge, and a brass sting at the end (resolving when the
  killer is caught, dark when the killer gets away).
  - **The board plays them for the room.** Phones play them only while no board is connected (players
    each at home on a call). They follow only public events, so a sound never tells anyone more than
    the board shows.
  - **Nothing old is replayed:** events a screen catches up on when it connects (the server marks them
    `replay`) stay silent, so a reload doesn't fire a volley of old shots.

## 9. Layouts
- **TV / board screen** (`/tv/CODE`, priority):
  - Overscan-safe margins (5vw / 3–5vh).
  - Two columns: on the left, the case file with the stamped code, QR and join address; on the right,
    the line-up and status.
  - Names are about 3.6vw tall.
  - **The lobby** (owner's choice of four layouts, 2026-12-25): the room's case folder lies open like a
    book, labelled "Case BKTR". The left page is the manila cover with the room code as a real rubber
    stamp (`components/CodeStamp.tsx`: a double frame, "★ ROOM CODE ★", worn red ink from an SVG
    filter with fixed seeds), centred on that page, then the QR code and the address (host on one
    line, the code in red on the next). The right page is a typed sheet held by a paperclip: the
    players as sticky notes in their seat colours (two columns, three from five players), a dashed
    empty note for the seats still free ("+ 6 more seats"), what the room waits for ("Every seat is
    taken." once full), and the game. A walkthrough page or an unknown game keeps the old two columns.
  - **During a game** (owner's request, 2026-12-25): the city on the left, and beside it a case folder
    (`game/TvSide.tsx`) with one typed sheet of paper (turn, tally, prompt, case log, deck) and a
    manila tab that only labels it, "Case BKTR". The players are sticky notes stuck down the folder's
    left edge, each in the player's own colour (`game/seatColors.ts`, the same colour as their dots
    and sticker on the watch page), a little askew. Whose turn it is: that note is bigger and glows
    in its colour. In a Spy Ring team game each agency is a bigger manila card sticking out past the
    edge (its colour down the spine, code name, trophies, who it caught) with its spies' notes stuck on
    it. The nine seat colours are dealt out by family (`game/spyRing/colors.ts`, owner's request,
    2026-12-25): warm for one agency, cool for another, green and yellow for a third, so partners look
    alike and rivals apart; the agency's colour is its family's. The board's name tags on the watch page
    wear the same colours.
  - **The notes never run off the folder** (`game/Stickers.tsx`, owner's request, 2026-12-25): when
    they don't fit its height, each slides up over the one before it, like notes stuck in a pile. The
    note under the pointer comes to the front whole, with barely a glow; the one whose turn it is stays
    the biggest and brightest. Notes at the top and bottom grow inward, never past the folder.
  - **Every name and score stays readable without a pointer** (owner's request, 2026-12-25): a TV has
    none. Each note's head (marked `data-head`: the name, and in Spy Ring the score under it) is never
    covered while the heads fit; the paper below the heads goes under the next note, as evenly as it
    can, and nothing slides under the note whose turn it is (in a team game, its agency's whole card),
    whose growth is kept clear on the side it grows. Only if the heads alone overrun do they give way,
    the mover's last, and never so far that a note starts above the one before it (`game/overlap.ts`).
    In front lies the note under the pointer or keyboard focus, then the note whose turn it is (or its
    agency's card), then the rest in order. On a screen under 800px tall the notes sit tighter.
- **The case folder's paper** (`.case-folder__sheet`): off-white typed paper with ink. The light
  colours made for the dark slate are re-inked on it by swapping the light tokens inside the sheet.
  In the case log every player's name is run over with a highlighter in their colour
  (`game/Marked.tsx`); the words stay the same, so colour is never the only cue.
- **Phone** (`/CODE`, priority):
  - One column, max 40rem.
  - The main action (Start, Play again, End game) sits in a sticky bar in the thumb zone, with Leave
    under it.
  - Touch targets are at least 44px.
  - **During a game** (`game/PlayerFolder.tsx`): the field (the board, or the cards to choose from)
    comes first, at the top, so the board fits on the first screen. Then the folder's typed sheets, one
    under another, each with its own manila tab: **Turn** (prompt, the action tabs, then the player's file),
    **The case** (sides or players as sticky notes, the tally, the hit list, the case log) and **More**
    (what each action does, How to play, the room buttons).
- **Laptop** (a player's screen at least 1024px wide, in landscape):
  - The game is one screen with nothing to scroll. The field fills the left at full height.
  - On the right, the same case folder with one sheet open at a time behind manila tabs (Turn, The
    case, More), and the confirm bar under it. A new decision opens the Turn sheet. Only the open sheet
    scrolls, if ever.
  - The lobby and the other pages keep the phone's column; the TV layout goes to one column under
    900px. The rest of remote-play polish stays for M11.

## 10. Interaction rules
- **Two taps for anything that affects others:** remove a player, leave, end the game. The first tap
  arms the button (red outline, new label), and it disarms after 4 s. Game moves use the same idea: the
  first tap chooses, a named confirm button acts.
- **Russian words agree with a suspect's gender** ("Ада убита", "Бруно убит") through the `_f`/`_m`
  i18n forms. Players' genders are unknown, so sentences about players avoid gendered verbs.
- **Errors say what happened and what to do,** in the interface's voice ("No room has the code BKTR.
  Check the code on the board."). The server sends codes; the texts live in `web/src/i18n/`.
- **Connection trouble is a blue bar at the top.** Refusals and timer nudges flash for 5 s above the
  action bar.
- **Hints are descriptions, not part of a field's name** (`aria-describedby`).

## 11. Notes for later
- **The game's name stays "Precinct Noir" in Latin letters in every language,** since it is also the
  address players type. Never translate it as «Нуар»: that is the Russian edition title of another game.

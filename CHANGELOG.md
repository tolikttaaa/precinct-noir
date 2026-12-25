# Changelog

What changed in each release of Precinct Noir, and what you can now play. Every release is live at
**https://precinctnoir.ttaaa.dev** once it's published. The full list of pull requests is in each
[GitHub release](https://github.com/tolikttaaa/precinct-noir/releases).

Pictures live in `docs/changelog/<version>/`. Videos of the browser games are attached to the release they
were recorded for: the TV on top, the players' laptops and phones below.

## Unreleased

## [v0.5.0](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.5.0): Cat Burglar (2026-12-25)

**New game: Cat Burglar,** for two. A cat burglar hides among the suspects and robs the city one treasure at a
time; the police chief posts officers and tries to make the arrest before all 25 treasures are gone.

![The TV during Cat Burglar: the city with a money bag on every card that still has its treasure, two officers with a blue “Police” ribbon across the corner, and the case folder with the haul](docs/changelog/v0.5.0/cat-burglar-tv.jpg)

- **On the board,** every suspect who still has their treasure carries a small gold money bag with `$` in the
  corner of their card. A uniformed officer wears a navy “Police” ribbon across the card's corner.
- **The case folder** counts the haul as a row of bags, "3 of 25", and keeps the case log: every robbery, every
  arrest that missed, every officer sworn in and sent home.
- **The cat burglar** steals from the eight suspects around them, or slips into another disguise from their
  three cards when the chief gets close. Nobody can tell a new disguise from the same one.
- **The police chief** accuses a suspect next to the plainclothes officer or a uniformed one. A wrong guess is
  only a miss. Swearing in puts the top card in uniform, the chief sends one officer home, and the burglar gets
  a free grab.

![The cat burglar's turn on a laptop: the suspects they can rob are lit, two officers wear the Police ribbon, and the folder's Steal tab is open](docs/changelog/v0.5.0/cat-burglar-laptop.jpg)

- **Two switches in the lobby:** the chief picks the plainclothes officer from three cards, and match play (two
  games, swapping sides; the bigger haul wins the match, and equal hauls are a draw).
- **How to play** has ten typed pages for Cat Burglar in English and Russian, with little city diagrams.
- **Observers** see who the burglar is, the officers and the next cards, and where each of them could be.

![The police chief's phone: the Swear in tab explains the move, and one button does it](docs/changelog/v0.5.0/cat-burglar-phone.jpg)

## [v0.4.0](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.4.0): case folders (2026-12-25)

**Case folders everywhere:** the TV and the players' screens look like the watch page now.

![The TV during a game: the city, and the case folder beside it with the players as sticky notes](docs/changelog/v0.4.0/tv-folder.jpg)

- **On the TV,** beside the city stands a case folder with a typed sheet: the turn, the tally, the
  prompt and the case log. The players are sticky notes on its edge, each in their own colour; whoever's
  turn it is gets a bigger note that glows. With many players the notes pile up like real paper, but every
  name and score stays readable; point at a note to bring it to the front.
- **The TV lobby** is the room's case folder lying open: the room code stamped like a real rubber stamp
  with the QR code under it, and the players as sticky notes on a clipped sheet, with the seats still
  free and the game.
- **In the case log,** every player's name is marked with a highlighter in their colour.
- **On a laptop,** the board fills the left and the folder stands on the right with three tabs: Turn,
  The case and More (help and the room buttons). A new turn opens Turn by itself.
- **On a phone,** the board comes first, so it fits on the first screen; the sheets follow below it.

**Observers, part two:** see the board through each player's eyes, and where everyone could be hiding.

![The watch page on a PC: the whole board, and the case folder beside it open on View](docs/changelog/v0.4.0/observer-folder.jpg)

- **One screen for the PC or the TV:** the whole board fits on the screen, with a case folder beside it. Its
  tabs are Game (turn and case log), View (whose eyes, and the dots on or off) and File (every secret), and
  its pages are typed paper, like real case documents.
- **Through each player's eyes:** the View tab switches between "The whole truth" and any one player's
  view: only their own card tagged, their hand marked, and only what they were told.
- **Where could they be:** a switch puts each player's coloured dot on every card they could still be on,
  going by everything said in the game and the cards the others hold. In a player's tab it's what that player
  has worked out so far. A sticky note per player, in their colour, on the folder's edge says how many places
  they could be.
- **Spy Ring, on the TV:** after an interrogation, the whole 3×3 square gets one bright frame, and the suspect
  who was asked about gets a thinner frame of its own, so it's easy to see from the sofa.

**Cards on the table:** every suspect card on a board is now the same size, and on the TV and the watch page
each card leans a little, like cards dealt on a table.

![A 7×7 Spy Ring board on the watch page: same-size cards, each leaning a little, never touching](docs/changelog/v0.4.0/card-tilt.jpg)

- **One size for every card:** a long name («Бернадетт», «Розалинда») shrinks its letters, never its card.
- **A slight lean, up to 3° either way:** each suspect always leans the same way, wherever the card moves.
  The cards never touch: a gap always shows between them.
- **Straight when you want it:** players' phones and laptops keep their cards straight, and a button with
  two cards in the TV's masthead lays them straight on that screen too.

## [v0.3.2](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.3.2): observers (2026-12-24)

**Observers:** someone who isn't playing can now watch a game with every secret in view.

![The watch page: name tags on the board, and every identity, hand and private line below it](docs/changelog/v0.3.2/observer.jpg)

- **The VIP decides:** "Let observers watch" in the house rules. Once it's on, the rules show the watch
  address, `/watch/CODE`.
- **The watch page** shows the board with a name tag on the card each player is hiding as. Under it, "The
  whole truth" lists every player's side, identity and hand, the hit list face down, the next cards in the
  deck, and every line told in private.
- **Nobody is watched in secret:** while an observer is connected, the TV and every phone show a red
  "👁 1 observer watching" stamp.
- **Changed your mind?** During a game the VIP can send observers away (tap twice). Turning the switch off
  closes their view at once.

## [v0.3.1](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.3.1): a tidier hit list (2026-12-02)

- **The Hit List:** once the list is done, it just says "No names left." (it no longer adds "0 names to
  come"). While the last target is up, the list says "The last name on the list."

## [v0.3.0](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.3.0): The Hit List (2026-12-02)

**New game: The Hit List**, for 2 players. A hitman works down a secret list of four targets; a sleuth has to
unmask them before the list runs out.

🎬 [Watch a hitman work through the list](https://github.com/tolikttaaa/precinct-noir/releases/download/v0.3.0/hit-list.mp4) (TV, a laptop and a Russian phone).

![The Hit List on the TV, a laptop and a phone: the target wears a crosshair](docs/changelog/v0.3.0/hit-session.jpg)

- **Pick it when hosting:** The Hit List is the third game in the "Choose a game" list.
- **The target** wears a red crosshair on the board, on the TV and on every phone. Beside the board, the
  list shows the target face up, the names still to come face down, and the ones crossed off.
- **The hitman** kills (only targets move the list on) or escapes into a new identity, which adds one more
  name to the list.
- **The sleuth** exposes a suspect next to them: right, and they win; wrong, and a face-down name leaves the
  list. Or they clear a suspect from their hand, and everyone learns whether the hitman is next to them.
- **Losing your cover:** if the hitman kills the sleuth's identity, everyone hears it, and the sleuth picks a
  new one from their hand.
- **House rules for the VIP:** "Clues from the dead", and "The hitman reads the list" (the hitman sees the
  face-down names in their file and picks which one leaves after a wrong guess).
- **How to play** has 10 pages for The Hit List in English and Russian.
- **The end:** the winner is named on every screen, with everyone's identity revealed and the names that
  never came up.

  ![Case closed: the hitman finished the list](docs/changelog/v0.3.0/win.jpg)

## [v0.2.0](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.2.0): Spy Ring (2026-12-02)

**New game: Spy Ring**, for 3 to 9 players (7 with a house rule). Everyone is a spy hiding as one of the
suspects. Catch the other spies to win trophies, and keep your own cover. From six players on, spies
work in agencies of two or three.

🎬 [Watch three spies play to the end](https://github.com/tolikttaaa/precinct-noir/releases/download/v0.2.0/spy-ring.mp4) (TV, a laptop, a Russian phone and an English phone).

![A Spy Ring game on the TV, a laptop and two phones](docs/changelog/v0.2.0/spy-session.jpg)

- **Pick it when hosting:** Spy Ring is the second game in the "Choose a game" list.
- **House rules for the VIP:** "Partners know each other" (agents see their partners' identities), "Seven
  players", and "No teams" (every spy plays alone, even with six or more).

  <img src="docs/changelog/v0.2.0/spy-lobby.jpg" alt="The VIP's lobby with Spy Ring's house rules" width="300">

- **Agencies** have a colour and a code name: Black Orchid, Grey Fedora, Silver Key and Red Ledger.
  Trophies show as tally marks, with the names of the suspects each side has caught.
- **Interrogate:** pick a suspect next to you (or yourself). Every spy in that 3×3 area raises a hand. The
  TV outlines the area and puts "Hand up" by each name for a few seconds, and the case log keeps it.

  ![The TV after an interrogation: the area outlined and a raised hand by Борис](docs/changelog/v0.2.0/tv-interrogation.jpg)

- **Catch:** name a suspect next to you. If a rival spy is hiding there, they're caught: you win a trophy and
  they slip into a new identity. Catching a partner just sounds like "nobody".
- **Your phone** keeps your cover in a file you hold open, lists your partners, and has tabs for Catch,
  Interrogate, Shift and Collapse, each saying why it can't be used right now.
- **How to play** has 10 pages for Spy Ring in English and Russian.

  <img src="docs/changelog/v0.2.0/guide-interrogate.jpg" alt="How to play: Interrogate" width="260"> <img src="docs/changelog/v0.2.0/guide-agencies.jpg" alt="How to play: Agencies" width="260">

- **The end:** the winner is named on every screen, with everyone's identity revealed.

  ![Case closed: Ann wins with 4 trophies](docs/changelog/v0.2.0/win.jpg)

Also: the browser games now record one video per game, and the dependencies were updated (i18next 27,
react-i18next 18, Gradle 9.9.3).

## [v0.1.1](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.1.1): rules pages, music and sound (2026-11-09)

- **The rules as typed pages in a case file**, turned one at a time with a paper sound. Each page has a
  small diagram of the city. Anyone can show the pages on the TV for everyone.

  <img src="docs/changelog/v0.1.1/rules-page-1.jpg" alt="How to play Shadow Duel, page 1" width="260"> <img src="docs/changelog/v0.1.1/rules-page-5.jpg" alt="How to play Shadow Duel: Move the city" width="260">

- **Noir background music** on the board and the home screen, and **a sound for every move**: a kill, an
  accusation, a shift, a collapse, the end of the game.
- **Volume sliders** for music and effects, and a language dropdown (English and Russian).

  <img src="docs/changelog/v0.1.1/sound-menu.jpg" alt="The sound menu on a phone" width="260">

## [v0.1.0](https://github.com/tolikttaaa/precinct-noir/releases/tag/v0.1.0): Shadow Duel, the first playable game (2026-11-09)

**New game: Shadow Duel**, for 2 players. One is a killer hiding among 25 suspects, the other an inspector
hunting them. Each secretly is one of the suspects.

🎬 [Watch two rounds of Shadow Duel](https://github.com/tolikttaaa/precinct-noir/releases/download/v0.2.0/shadow-duel.mp4) (recorded on v0.2.0).

![Shadow Duel on the TV, a laptop and a Russian phone](docs/changelog/v0.1.0/duel-session.jpg)

- **Host on a TV, join from phones and laptops** with a 4-letter room code or a QR code. The first player is
  the VIP, who picks the game and starts it. English and Russian.

  ![The home screen: host a game or join one](docs/changelog/v0.1.0/home.jpg)

- **Choose a game** when hosting. The modes still to come are listed as "Coming later".

  ![Choose a game](docs/changelog/v0.1.0/choose-game.jpg)

- **The board** is the city of suspects with a portrait for every suspect, on an evidence wall. Rows and columns
  shift, bodies pile up, and the city closes up. The case log says what happened.

  ![Shadow Duel's board on the TV](docs/changelog/v0.1.0/duel-board.jpg)

- **Your phone** shows your secret identity and evidence in a file you hold open, action tabs with reasons,
  and a "How to play" walkthrough.
- The site shows which version is live; only published releases deploy.

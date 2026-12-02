# Changelog

What changed in each release of Precinct Noir, and what you can now play. Every release is live at
**https://precinctnoir.ttaaa.dev** once it's published. The full list of pull requests is in each
[GitHub release](https://github.com/tolikttaaa/precinct-noir/releases).

Pictures live in `docs/changelog/<version>/`. Videos of the browser games are attached to the release they
were recorded for: the TV on top, the players' laptops and phones below.

## Unreleased

Nothing yet.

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

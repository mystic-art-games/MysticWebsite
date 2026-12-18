# Helianthe website information architecture

- The main navigation is **Play**, **About**, **Cards**, **Decks**, **Profiles**, and **Get the Game**. Get the Game previews the physical base game and offers a launch notification request by email and a shortcut to Play. Play is the lobby for signed-in players. Use “table” in player-facing Play copy. Profiles covers community members. Patron records belong in Cards.
- About contains **Overview**, **Rules**, **Factions**, **Glossary**, and **Ideas**. Keep About active for all five subtabs. Keep the subtab navigation visible while its content scrolls and accessible by keyboard and on mobile.
- Preserve the About links `#about`, `#rules`, `#factions`, `#glossary`, and `#ideas`. The legacy fragments `#patrons` and `#rules-glossary` resolve to Cards and Glossary.
- Rules covers the full tabletop procedure and Glossary defines keywords and markers. Factions presents the visions and card identities. Ideas is publicly readable and requires sign-in to post.

The navigation markup lives in [index.html](index.html). Fragment routing and tab behavior live in [app.mjs](app.mjs).

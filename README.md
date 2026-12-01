# Crowns of the Realm

Online medieval strategy card game for 2–4 players. The project is a Node.js + Express + Socket.IO app intended for GitHub and Render.

## Run locally

1. Install Node.js 18 or newer.
2. Open this folder in a terminal.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000` in your browser. Open another browser/incognito window to test another player.

## Deploy to GitHub + Render

1. Create a GitHub repository and upload the contents of this folder (not the ZIP file itself).
2. In Render, choose **New → Web Service** and connect that GitHub repository.
3. Runtime: **Node**.
4. Build command: `npm install`.
5. Start command: `npm start`.
6. Deploy. Render supplies the `PORT` environment variable automatically.
7. Open the Render URL. One player creates a room and shares the six-character room code. Other players join with that code.

The `/health` endpoint returns a small JSON health check.

## Rules implemented

- 2–4 players, three rounds, three card plays per player per round.
- Each player starts with 3 coins, a 15-card deck and 6 cards in hand.
- Card selection is simultaneous and hidden; placement is sequential in a shuffled turn order.
- Five locations: Ironhold, Golden Court, Forgotten Keep, Blood Arena and Black Bazaar.
- The three numbered locations award their position rewards to the highest-ranked cards. Rewarded cards leave the board; other cards remain.
- Blood Arena awards +3 to a unique highest card; a tie awards +1 to every player.
- Black Bazaar pays +1 for every card placed there and clears the location.
- Card abilities 1–15 are included. Cards 11–14 are original abilities created for this version.

## Notes / design decisions

- With 3 or 4 players, the premium reward on each numbered location is in a different position. With 2 players, three distinct positions are mathematically impossible, so the premium position rotates between rounds for fairness.
- Card 4 swaps with the adjacent card after the location is sorted. The swap can therefore temporarily change the normal value order.
- Card 5 becomes value 15 for the round when it is the only card of its colour at that location.
- Card 10 can be boosted to 13 by paying 2 coins. The boosted card does not also trigger card 13's Tax Collector ability.
- The game state is currently held in server memory. If the Render service restarts, active rooms are lost; persistent room recovery is not included in this first version.

// game.js — Checkers game logic (to be implemented)
// HTML structure and CSS are defined in index.html / style.css.
// Key DOM hooks available for the game engine:
//
//   Board squares : document.querySelectorAll('.square')          — [data-row][data-col]
//   Pieces        : document.querySelectorAll('.piece')           — [data-player]
//   Status bar    : #status-message, #turn-indicator[data-player]
//   Piece counts  : #count-player1, #count-player2
//   Captured      : #captured-player1, #captured-player2
//   New Game btn  : #btn-new-game
//   Play Again btn: #btn-play-again
//   Overlay       : #overlay  (toggle `hidden` attribute)
//   Overlay msg   : #overlay-message, #overlay-title
//   Player panels : #panel-player1, #panel-player2  (add/remove .is-active)
//
// CSS state classes to apply during gameplay:
//   .square--selected   — the currently selected square
//   .square--valid-move — reachable target squares
//   .square--must-jump  — pieces that must capture this turn
//   .piece--selected    — the currently selected piece
//   .piece--king        — promoted king piece
//   .board.has-selection — set on #board while a piece is selected

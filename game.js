/**
 * Checkers – game logic
 *
 * Board layout
 *   Row 0 = top of screen.  Red pieces start at rows 0-2 and move DOWN (↓).
 *   Row 7 = bottom.         Black pieces start at rows 5-7 and move UP (↑).
 *
 * Playable squares are "dark" squares where (row + col) % 2 === 1.
 *
 * Rules enforced
 *   • Mandatory capture – if any jump is available, only jumps are legal.
 *   • Multi-jump – after a capture the piece must keep jumping if possible,
 *     unless it was just kinged (standard American checkers rule).
 *   • King promotion – on reaching the far rank.
 *   • Win conditions – opponent has no pieces OR has no legal moves.
 */

'use strict';

const SIZE = 8;

// ── Game state ────────────────────────────────────────────
let board;            // board[r][c] = null | { color: 'red'|'black', king: bool }
let currentPlayer;    // 'red' | 'black'
let selectedSq;       // { r, c } | null  – square the player has selected
let validMoves;       // Move[] – legal destinations for the selected piece
let multiJumpSq;      // { r, c } | null  – piece locked mid multi-jump
let gameOver;

// A Move: { fromR, fromC, toR, toC, capR, capC }
// capR/capC are null for simple (non-capture) moves.

// ── Helpers ───────────────────────────────────────────────
function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function dirs(piece) {
  if (piece.king) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return piece.color === 'red' ? [[1, -1], [1, 1]] : [[-1, -1], [-1, 1]];
}

// ── Move generation ───────────────────────────────────────

/** Returns { simples, jumps } for the piece at (r, c) on the given board. */
function movesForPiece(r, c, brd) {
  const piece = brd[r][c];
  if (!piece) return { simples: [], jumps: [] };

  const simples = [];
  const jumps = [];

  for (const [dr, dc] of dirs(piece)) {
    const nr = r + dr, nc = c + dc;
    if (!inBounds(nr, nc)) continue;

    if (!brd[nr][nc]) {
      simples.push({ fromR: r, fromC: c, toR: nr, toC: nc, capR: null, capC: null });
    } else if (brd[nr][nc].color !== piece.color) {
      const jr = nr + dr, jc = nc + dc;
      if (inBounds(jr, jc) && !brd[jr][jc]) {
        jumps.push({ fromR: r, fromC: c, toR: jr, toC: jc, capR: nr, capC: nc });
      }
    }
  }

  return { simples, jumps };
}

/**
 * All legal moves for `player` on `brd`.
 * If any capture exists, only captures are returned (mandatory capture rule).
 */
function allMovesForPlayer(player, brd) {
  const simples = [];
  const jumps = [];

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (brd[r][c]?.color !== player) continue;
      const m = movesForPiece(r, c, brd);
      simples.push(...m.simples);
      jumps.push(...m.jumps);
    }
  }

  return jumps.length > 0 ? jumps : simples;
}

// ── Board mutation ────────────────────────────────────────

/** Returns a deep-copied board with `move` applied. */
function applyMove(move, brd) {
  const nb = brd.map(row => row.map(cell => (cell ? { ...cell } : null)));
  const piece = { ...nb[move.fromR][move.fromC] };

  nb[move.toR][move.toC] = piece;
  nb[move.fromR][move.fromC] = null;

  if (move.capR !== null) nb[move.capR][move.capC] = null;

  // King promotion
  if (piece.color === 'red'   && move.toR === SIZE - 1) piece.king = true;
  if (piece.color === 'black' && move.toR === 0)        piece.king = true;

  return nb;
}

// ── Win detection ─────────────────────────────────────────

/**
 * Returns 'red' | 'black' | null.
 * Checked after each move, against the player whose turn it now is.
 */
function detectWinner(brd, nextPlayer) {
  let redPieces = 0, blackPieces = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (brd[r][c]?.color === 'red')   redPieces++;
      if (brd[r][c]?.color === 'black') blackPieces++;
    }
  }

  if (redPieces   === 0) return { winner: 'black', reason: 'Red has no pieces left.' };
  if (blackPieces === 0) return { winner: 'red',   reason: 'Black has no pieces left.' };

  if (allMovesForPlayer(nextPlayer, brd).length === 0) {
    const other = nextPlayer === 'red' ? 'black' : 'red';
    return { winner: other, reason: `${cap(nextPlayer)} has no legal moves.` };
  }

  return null;
}

// ── Init ──────────────────────────────────────────────────
function initGame() {
  board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  currentPlayer = 'red';
  selectedSq    = null;
  validMoves    = [];
  multiJumpSq   = null;
  gameOver      = false;

  // Red pieces: rows 0-2 on dark squares
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < SIZE; c++)
      if ((r + c) % 2 === 1) board[r][c] = { color: 'red', king: false };

  // Black pieces: rows 5-7 on dark squares
  for (let r = 5; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if ((r + c) % 2 === 1) board[r][c] = { color: 'black', king: false };
}

// ── Input handling ────────────────────────────────────────
function handleSquareClick(r, c) {
  if (gameOver) return;

  const clickedPiece = board[r][c];

  // ── Mid multi-jump: only valid jumps from locked piece ──
  if (multiJumpSq) {
    if (r === multiJumpSq.r && c === multiJumpSq.c) return; // re-click locked piece

    const move = validMoves.find(m => m.toR === r && m.toC === c);
    if (move) {
      executeMove(move);
    } else {
      flashInvalid(r, c);
    }
    return;
  }

  // ── Selecting own piece ──────────────────────────────────
  if (clickedPiece && clickedPiece.color === currentPlayer) {
    const playerMoves = allMovesForPlayer(currentPlayer, board);
    const mustJump    = playerMoves.some(m => m.capR !== null);

    const { simples, jumps } = movesForPiece(r, c, board);
    const pieceMoves = mustJump
      ? jumps                                          // only jumps allowed
      : (jumps.length > 0 ? jumps : simples);          // prefer jumps if available

    if (pieceMoves.length === 0) {
      // This piece can't move (likely mandatory capture elsewhere)
      flashInvalid(r, c);
      return;
    }

    selectedSq = { r, c };
    validMoves = pieceMoves;
    render();
    return;
  }

  // ── Moving to a destination ──────────────────────────────
  if (selectedSq) {
    const move = validMoves.find(m => m.toR === r && m.toC === c);
    if (move) {
      executeMove(move);
    } else {
      // Clicking empty non-target or opponent piece
      flashInvalid(r, c);
    }
    return;
  }

  // ── Nothing selected, clicking empty / opponent piece ───
  if (!clickedPiece || clickedPiece.color !== currentPlayer) {
    flashInvalid(r, c);
  }
}

function executeMove(move) {
  const movingPiece = board[move.fromR][move.fromC];
  const wasKing     = movingPiece.king;

  board = applyMove(move, board);

  const isJump    = move.capR !== null;
  const justKinged = !wasKing && (
    (movingPiece.color === 'red'   && move.toR === SIZE - 1) ||
    (movingPiece.color === 'black' && move.toR === 0)
  );

  // Check for multi-jump (not allowed after kinging in standard rules)
  if (isJump && !justKinged) {
    const { jumps } = movesForPiece(move.toR, move.toC, board);
    if (jumps.length > 0) {
      multiJumpSq = { r: move.toR, c: move.toC };
      selectedSq  = { r: move.toR, c: move.toC };
      validMoves  = jumps;
      render();
      return;
    }
  }

  endTurn();
}

function endTurn() {
  multiJumpSq  = null;
  selectedSq   = null;
  validMoves   = [];

  const nextPlayer = currentPlayer === 'red' ? 'black' : 'red';
  const result     = detectWinner(board, nextPlayer);

  if (result) {
    gameOver = true;
    render();
    showWinOverlay(result.winner, result.reason);
    return;
  }

  currentPlayer = nextPlayer;
  render();
}

// ── Visual feedback ───────────────────────────────────────
function flashInvalid(r, c) {
  render(); // ensure board is up-to-date first
  const sq = document.querySelector(`[data-r="${r}"][data-c="${c}"]`);
  if (!sq) return;
  sq.classList.remove('invalid-flash'); // reset in case it's already flashing
  // Force reflow so re-adding the class triggers the animation again
  void sq.offsetWidth;
  sq.classList.add('invalid-flash');
  sq.addEventListener('animationend', () => sq.classList.remove('invalid-flash'), { once: true });
}

function showWinOverlay(winner, reason) {
  document.getElementById('win-message').textContent = `${cap(winner)} Wins!`;
  document.getElementById('win-reason').textContent  = reason;
  document.getElementById('win-overlay').classList.remove('hidden');
}

function hideWinOverlay() {
  document.getElementById('win-overlay').classList.add('hidden');
}

// ── Rendering ─────────────────────────────────────────────
function render() {
  const boardEl = document.getElementById('board');
  boardEl.innerHTML = '';

  // Piece counts
  let redCount = 0, blackCount = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c]?.color === 'red')   redCount++;
      if (board[r][c]?.color === 'black') blackCount++;
    }

  document.getElementById('red-count').textContent   = `Red: ${redCount}`;
  document.getElementById('black-count').textContent = `Black: ${blackCount}`;

  // Turn indicator
  document.getElementById('turn-text').textContent = gameOver
    ? 'Game Over'
    : `${cap(currentPlayer)}'s Turn`;
  const dot = document.getElementById('turn-dot');
  dot.className = `color-dot ${currentPlayer}`;

  // Pre-compute which squares are valid targets
  const targetSet = new Set(validMoves.map(m => `${m.toR},${m.toC}`));

  // Can-move set (pieces that have legal moves this turn, before selection)
  const canMoveSet = new Set();
  if (!selectedSq && !multiJumpSq && !gameOver) {
    const playerMoves = allMovesForPlayer(currentPlayer, board);
    const mustJump    = playerMoves.some(m => m.capR !== null);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c]?.color !== currentPlayer) continue;
        const { simples, jumps } = movesForPiece(r, c, board);
        const moves = mustJump ? jumps : (jumps.length > 0 ? jumps : simples);
        if (moves.length > 0) canMoveSet.add(`${r},${c}`);
      }
    }
  }

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const sq = document.createElement('div');
      sq.className = 'square';
      sq.dataset.r = r;
      sq.dataset.c = c;

      const isLight = (r + c) % 2 === 0;
      sq.classList.add(isLight ? 'light' : 'dark');

      const isSelected    = selectedSq  && selectedSq.r  === r && selectedSq.c  === c;
      const isMultiLocked = multiJumpSq && multiJumpSq.r === r && multiJumpSq.c === c;
      const isTarget      = targetSet.has(`${r},${c}`);
      const canMove       = canMoveSet.has(`${r},${c}`);

      if (isSelected || isMultiLocked) sq.classList.add('selected');
      if (isTarget)                    sq.classList.add('valid-move');
      if (canMove)                     sq.classList.add('can-move');

      const piece = board[r][c];
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.className = `piece ${piece.color}${piece.king ? ' king' : ''}`;
        sq.appendChild(pieceEl);
      } else if (isTarget && !isLight) {
        // Show a dot on empty valid-move dark squares
        const dot = document.createElement('div');
        dot.className = 'move-dot';
        sq.appendChild(dot);
      }

      sq.addEventListener('click', () => handleSquareClick(r, c));
      boardEl.appendChild(sq);
    }
  }
}

// ── Utilities ─────────────────────────────────────────────
function cap(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ── Bootstrap ─────────────────────────────────────────────
function resetGame() {
  hideWinOverlay();
  initGame();
  render();
}

document.getElementById('reset-btn').addEventListener('click', resetGame);
document.getElementById('play-again-btn').addEventListener('click', resetGame);

initGame();
render();

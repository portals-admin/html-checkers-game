'use strict';

// ─── Constants ──────────────────────────────────────────────────────────────

const ROWS = 8;
const COLS = 8;
const RED   = 'red';
const BLACK = 'black';

// ─── State ───────────────────────────────────────────────────────────────────

let board = [];          // board[row][col] = null | { color, isKing }
let currentTurn = RED;
let selected = null;     // { row, col } of the currently selected piece
let validMoves = [];     // [{ row, col, captures: [{row,col}] }]
let mustJumpFrom = null; // { row, col } — set during a multi-jump sequence

// ─── Initialisation ──────────────────────────────────────────────────────────

function initBoard() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isDarkSquare(r, c)) continue;
      if (r < 3)        board[r][c] = { color: BLACK, isKing: false };
      else if (r > 4)   board[r][c] = { color: RED,   isKing: false };
    }
  }

  currentTurn  = RED;
  selected     = null;
  validMoves   = [];
  mustJumpFrom = null;
}

function isDarkSquare(r, c) {
  return (r + c) % 2 === 1;
}

// ─── Move Validation ─────────────────────────────────────────────────────────

/**
 * Returns all legal moves for a piece at (r, c).
 * Each move: { row, col, captures: [{row, col}] }
 * Captures array is empty for simple moves, populated for jumps.
 */
function getMovesForPiece(r, c) {
  const piece = board[r][c];
  if (!piece) return [];

  const jumps = getJumpsForPiece(r, c);
  if (jumps.length > 0) return jumps;

  return getSimpleMovesForPiece(r, c);
}

function getSimpleMovesForPiece(r, c) {
  const piece = board[r][c];
  const moves = [];

  for (const [dr, dc] of getMoveDirections(piece)) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc) && board[nr][nc] === null) {
      moves.push({ row: nr, col: nc, captures: [] });
    }
  }
  return moves;
}

/**
 * Returns all jump chains reachable from (r, c).
 * Uses DFS so multi-jumps are fully expanded.
 */
function getJumpsForPiece(r, c, visited = null) {
  const piece = board[r][c];
  if (!piece) return [];

  if (visited === null) visited = new Set();

  const jumps = [];

  for (const [dr, dc] of getMoveDirections(piece)) {
    const mr = r + dr;       // middle (captured) square
    const mc = c + dc;
    const lr = r + dr * 2;  // landing square
    const lc = c + dc * 2;

    if (!inBounds(lr, lc)) continue;
    const middle = board[mr][mc];
    if (!middle || middle.color === piece.color) continue;
    if (board[lr][lc] !== null) continue;

    const captureKey = `${mr},${mc}`;
    if (visited.has(captureKey)) continue;

    // Temporarily execute the jump to explore multi-jumps
    const savedMiddle  = board[mr][mc];
    const savedLanding = board[lr][lc];
    const savedOrigin  = board[r][c];

    board[mr][mc] = null;
    board[lr][lc] = { ...piece };
    board[r][c]   = null;

    // Check if landing promotes to king (affects subsequent jump directions)
    const promoted = wouldPromote(piece, lr);
    if (promoted) board[lr][lc].isKing = true;

    visited.add(captureKey);
    const continuations = getJumpsForPiece(lr, lc, visited);
    visited.delete(captureKey);

    board[r][c]   = savedOrigin;
    board[lr][lc] = savedLanding;
    board[mr][mc] = savedMiddle;

    if (continuations.length === 0) {
      // This jump ends here
      jumps.push({ row: lr, col: lc, captures: [{ row: mr, col: mc }] });
    } else {
      // Prepend this capture to each continuation path
      for (const cont of continuations) {
        jumps.push({
          row: cont.row,
          col: cont.col,
          captures: [{ row: mr, col: mc }, ...cont.captures],
        });
      }
    }
  }

  return jumps;
}

/** Direction vectors a piece can move/jump toward. */
function getMoveDirections(piece) {
  if (piece.isKing) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  if (piece.color === RED)   return [[-1, -1], [-1, 1]];   // red moves up (decreasing row)
  return [[1, -1], [1, 1]];                                 // black moves down
}

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

// ─── Forced-Capture Enforcement ──────────────────────────────────────────────

/**
 * If any piece of currentTurn can jump, ALL moves for that turn must be jumps.
 * Returns the full set of legal moves for the current player.
 * Each entry: { fromRow, fromCol, toRow, toCol, captures }
 */
function getAllLegalMoves() {
  const allMoves = [];
  const jumpMoves = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== currentTurn) continue;

      const moves = getMovesForPiece(r, c);
      for (const m of moves) {
        const entry = { fromRow: r, fromCol: c, toRow: m.row, toCol: m.col, captures: m.captures };
        allMoves.push(entry);
        if (m.captures.length > 0) jumpMoves.push(entry);
      }
    }
  }

  return jumpMoves.length > 0 ? jumpMoves : allMoves;
}

/** Moves available from a specific square, respecting the forced-jump rule. */
function getLegalMovesFrom(r, c) {
  const allLegal = getAllLegalMoves();
  return allLegal.filter(m => m.fromRow === r && m.fromCol === c);
}

// ─── Move Execution ──────────────────────────────────────────────────────────

/**
 * Executes a move. Returns true if the turn switches, false if a multi-jump
 * continuation is required.
 */
function executeMove(fromR, fromC, toR, toC, captures) {
  const piece = board[fromR][fromC];

  // Remove captured pieces
  for (const cap of captures) {
    board[cap.row][cap.col] = null;
  }

  // Move piece
  board[toR][toC] = piece;
  board[fromR][fromC] = null;

  // King promotion
  if (wouldPromote(piece, toR)) {
    board[toR][toC].isKing = true;
    // After promotion via jump, no further multi-jump on this turn
    switchTurn();
    return true;
  }

  // Check for mandatory multi-jump continuation
  if (captures.length > 0) {
    const furtherJumps = getJumpsForPiece(toR, toC);
    if (furtherJumps.length > 0) {
      mustJumpFrom = { row: toR, col: toC };
      return false; // same player continues
    }
  }

  switchTurn();
  return true;
}

function wouldPromote(piece, row) {
  if (piece.isKing) return false;
  return (piece.color === RED && row === 0) || (piece.color === BLACK && row === ROWS - 1);
}

function switchTurn() {
  mustJumpFrom = null;
  currentTurn = currentTurn === RED ? BLACK : RED;
}

// ─── Win Condition ────────────────────────────────────────────────────────────

function checkWin() {
  let redCount   = 0;
  let blackCount = 0;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === RED)   redCount++;
      if (p.color === BLACK) blackCount++;
    }
  }

  if (redCount   === 0) return BLACK;
  if (blackCount === 0) return RED;

  // No legal moves for current player → opponent wins
  if (getAllLegalMoves().length === 0) {
    return currentTurn === RED ? BLACK : RED;
  }

  return null; // game ongoing
}

// ─── Piece & Score Counts ─────────────────────────────────────────────────────

function getPieceCounts() {
  let red = 0, black = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p?.color === RED)   red++;
      if (p?.color === BLACK) black++;
    }
  }
  return { red, black };
}

// ─── Rendering ────────────────────────────────────────────────────────────────

function render() {
  const boardEl = document.getElementById('board');
  boardEl.innerHTML = '';

  const legalFromSelected = selected
    ? getLegalMovesFrom(selected.row, selected.col)
    : [];
  const highlightedSquares = new Set(legalFromSelected.map(m => `${m.toRow},${m.toCol}`));

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sq = document.createElement('div');
      sq.className = `square ${isDarkSquare(r, c) ? 'dark' : 'light'}`;
      sq.dataset.row = r;
      sq.dataset.col = c;

      // Highlight: selected square
      if (selected && selected.row === r && selected.col === c) {
        sq.classList.add('selected-square');
      }

      // Highlight: valid destinations
      if (highlightedSquares.has(`${r},${c}`)) {
        sq.classList.add('highlighted');
      }

      // Piece
      const piece = board[r][c];
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.className = `piece ${piece.color}`;
        if (piece.isKing)                                     pieceEl.classList.add('king');
        if (selected?.row === r && selected?.col === c)       pieceEl.classList.add('selected');
        sq.appendChild(pieceEl);
      }

      sq.addEventListener('click', () => handleSquareClick(r, c));
      boardEl.appendChild(sq);
    }
  }

  // Status bar
  const dot  = document.getElementById('turn-color-dot');
  const text = document.getElementById('turn-text');
  dot.className  = `dot ${currentTurn}`;
  text.textContent = `${capitalize(currentTurn)}'s turn`;

  const { red, black } = getPieceCounts();
  document.getElementById('red-count').textContent   = `Red: ${red}`;
  document.getElementById('black-count').textContent = `Black: ${black}`;
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ─── Interaction ──────────────────────────────────────────────────────────────

function handleSquareClick(r, c) {
  const winner = checkWin();
  if (winner) return;

  const clickedPiece = board[r][c];

  // ── If a multi-jump is in progress, only the jumping piece can move ──
  if (mustJumpFrom) {
    if (r === mustJumpFrom.row && c === mustJumpFrom.col) {
      // Re-selecting the jumping piece; do nothing (already selected)
      return;
    }

    // Attempt to complete the jump
    const move = validMoves.find(m => m.toRow === r && m.toCol === c);
    if (move) {
      applyMove(move);
    }
    return;
  }

  // ── Selecting a friendly piece ───────────────────────────────────────
  if (clickedPiece && clickedPiece.color === currentTurn) {
    const legalMoves = getLegalMovesFrom(r, c);
    if (legalMoves.length === 0) {
      // Piece has no moves (forced-capture rule may exclude it)
      return;
    }
    selected   = { row: r, col: c };
    validMoves = legalMoves;
    render();
    return;
  }

  // ── Moving to a highlighted destination ──────────────────────────────
  if (selected) {
    const move = validMoves.find(m => m.toRow === r && m.toCol === c);
    if (move) {
      applyMove(move);
      return;
    }
  }

  // ── Click on an empty/unselectable square — clear selection ──────────
  selected   = null;
  validMoves = [];
  render();
}

function applyMove(move) {
  const turnSwitched = executeMove(
    move.fromRow, move.fromCol,
    move.toRow,   move.toCol,
    move.captures
  );

  if (!turnSwitched) {
    // Multi-jump: keep the landing piece selected
    selected   = { row: move.toRow, col: move.toCol };
    validMoves = getLegalMovesFrom(move.toRow, move.toCol);
  } else {
    selected   = null;
    validMoves = [];
  }

  render();

  const winner = checkWin();
  if (winner) showGameOver(winner);
}

// ─── Game Over ────────────────────────────────────────────────────────────────

function showGameOver(winner) {
  document.getElementById('game-over-title').textContent   = 'Game Over';
  document.getElementById('game-over-message').textContent =
    `${capitalize(winner)} wins!`;
  document.getElementById('game-over-overlay').classList.remove('hidden');
}

function hideGameOver() {
  document.getElementById('game-over-overlay').classList.add('hidden');
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────

function startNewGame() {
  hideGameOver();
  initBoard();
  render();
}

document.getElementById('new-game-btn').addEventListener('click', startNewGame);
document.getElementById('play-again-btn').addEventListener('click', startNewGame);

startNewGame();

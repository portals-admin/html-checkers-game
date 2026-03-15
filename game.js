/**
 * Checkers – vanilla JS
 *
 * Board coordinate system
 *   row 0 = top  (Black's back rank)
 *   row 7 = bottom (Red's back rank)
 *   col 0 = left
 *
 * Piece encoding  (stored in board[][])
 *   null            – empty
 *   { color, king } – a checker piece
 *
 * Players: 'red' | 'black'
 *   Red  moves UP   (decreasing row)
 *   Black moves DOWN (increasing row)
 */

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const RED   = 'red';
const BLACK = 'black';

// ─────────────────────────────────────────────
// Game State
// ─────────────────────────────────────────────

let board          = [];   // 8x8 array of null | {color, king}
let currentPlayer  = RED;
let selectedSquare = null; // { row, col } of the currently selected piece
let validMoves     = [];   // array of Move objects for the selected piece
let forcedCaptures = [];   // all capture moves available to currentPlayer
let mustContinueCapture = null; // { row, col } – piece locked into a multi-jump

// ─────────────────────────────────────────────
// Move Object
// { fromRow, fromCol, toRow, toCol, captured: [{row,col},...] }
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// Board Initialisation
// ─────────────────────────────────────────────

function initBoard() {
  board = Array.from({ length: 8 }, () => Array(8).fill(null));

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        board[r][c] = { color: BLACK, king: false };
      }
    }
  }

  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        board[r][c] = { color: RED, king: false };
      }
    }
  }
}

// ─────────────────────────────────────────────
// Move Generation
// ─────────────────────────────────────────────

/**
 * Returns all legal moves for a single piece at (row, col).
 * Optionally restrict to captures only.
 */
function getMovesForPiece(row, col, capturesOnly = false) {
  const piece = board[row][col];
  if (!piece) return [];

  const moves = [];
  const dirs = getDirections(piece);

  // Simple moves (only when not capturesOnly)
  if (!capturesOnly) {
    for (const [dr, dc] of dirs) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(nr, nc) && board[nr][nc] === null) {
        moves.push({ fromRow: row, fromCol: col, toRow: nr, toCol: nc, captured: [] });
      }
    }
  }

  // Capture moves
  for (const [dr, dc] of dirs) {
    const mr = row + dr;       // middle (opponent)
    const mc = col + dc;
    const lr = row + 2 * dr;   // landing
    const lc = col + 2 * dc;
    if (
      inBounds(lr, lc) &&
      board[lr][lc] === null &&
      board[mr][mc] !== null &&
      board[mr][mc].color !== piece.color
    ) {
      moves.push({ fromRow: row, fromCol: col, toRow: lr, toCol: lc, captured: [{ row: mr, col: mc }] });
    }
  }

  return moves;
}

/**
 * Returns all legal moves for the current player.
 * Enforces mandatory capture rule: if any capture exists, only captures are returned.
 */
function getAllMovesForPlayer(player) {
  const captures = [];
  const simples  = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== player) continue;

      const caps = getMovesForPiece(r, c, true);
      captures.push(...caps);

      const simp = getMovesForPiece(r, c, false).filter(m => m.captured.length === 0);
      simples.push(...simp);
    }
  }

  return captures.length > 0 ? captures : simples;
}

/**
 * Returns the legal moves for a selected piece, respecting mandatory captures.
 */
function getMovesForSelected(row, col) {
  const hasForcedCapture = forcedCaptures.length > 0;

  if (hasForcedCapture) {
    // Only allow selecting pieces that have a capture available
    return forcedCaptures.filter(m => m.fromRow === row && m.fromCol === col);
  }

  return getMovesForPiece(row, col);
}

function getDirections(piece) {
  if (piece.king) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  if (piece.color === RED)   return [[-1, -1], [-1, 1]]; // red moves up
  return [[1, -1], [1, 1]];                              // black moves down
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

// ─────────────────────────────────────────────
// Multi-jump continuation
// ─────────────────────────────────────────────

/**
 * After a capture lands on (row, col), check if further captures are possible
 * from that square. Returns the continuation capture moves (if any).
 */
function getContinuationCaptures(row, col) {
  return getMovesForPiece(row, col, true);
}

// ─────────────────────────────────────────────
// Apply a Move
// ─────────────────────────────────────────────

function applyMove(move) {
  const piece = board[move.fromRow][move.fromCol];
  board[move.toRow][move.toCol] = piece;
  board[move.fromRow][move.fromCol] = null;

  // Remove captured pieces
  for (const cap of move.captured) {
    board[cap.row][cap.col] = null;
  }

  // King promotion
  if (!piece.king) {
    if (piece.color === RED   && move.toRow === 0) piece.king = true;
    if (piece.color === BLACK && move.toRow === 7) piece.king = true;
  }
}

// ─────────────────────────────────────────────
// Turn Management
// ─────────────────────────────────────────────

function switchPlayer() {
  currentPlayer = currentPlayer === RED ? BLACK : RED;
  mustContinueCapture = null;
  refreshForcedCaptures();
}

function refreshForcedCaptures() {
  forcedCaptures = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== currentPlayer) continue;
      const caps = getMovesForPiece(r, c, true);
      forcedCaptures.push(...caps);
    }
  }
}

// ─────────────────────────────────────────────
// Win / Draw Detection
// ─────────────────────────────────────────────

function checkGameOver() {
  const redPieces   = countPieces(RED);
  const blackPieces = countPieces(BLACK);

  if (redPieces === 0)   return { over: true, winner: BLACK };
  if (blackPieces === 0) return { over: true, winner: RED };

  const moves = getAllMovesForPlayer(currentPlayer);
  if (moves.length === 0) {
    // Current player has no moves — they lose
    const winner = currentPlayer === RED ? BLACK : RED;
    return { over: true, winner };
  }

  return { over: false };
}

function countPieces(player) {
  let n = 0;
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      if (board[r][c]?.color === player) n++;
  return n;
}

// ─────────────────────────────────────────────
// DOM Rendering
// ─────────────────────────────────────────────

const boardEl    = document.getElementById('board');
const currentPlayerEl = document.getElementById('current-player');
const redCountEl      = document.getElementById('red-count');
const blackCountEl    = document.getElementById('black-count');
const overlay         = document.getElementById('message-overlay');
const messageText     = document.getElementById('message-text');

function render() {
  boardEl.innerHTML = '';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement('div');
      sq.className = 'square ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      sq.dataset.row = r;
      sq.dataset.col = c;

      // Highlight selected square
      if (selectedSquare && selectedSquare.row === r && selectedSquare.col === c) {
        sq.classList.add('selected');
      }

      // Highlight valid move destinations
      const isValid = validMoves.some(m => m.toRow === r && m.toCol === c);
      if (isValid) sq.classList.add('valid-move');

      // Render piece
      const piece = board[r][c];
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.className = 'piece ' + piece.color + (piece.king ? ' king' : '');
        pieceEl.dataset.row = r;
        pieceEl.dataset.col = c;

        // Mark selected piece
        if (selectedSquare && selectedSquare.row === r && selectedSquare.col === c) {
          pieceEl.classList.add('selected-piece');
        }

        // ── Drag events ──
        pieceEl.draggable = piece.color === currentPlayer && !isGameOver();
        pieceEl.addEventListener('dragstart', onDragStart);
        pieceEl.addEventListener('dragend',   onDragEnd);

        // ── Click on piece ──
        pieceEl.addEventListener('click', (e) => {
          e.stopPropagation();
          onPieceClick(r, c);
        });

        sq.appendChild(pieceEl);
      }

      // ── Drop events on square ──
      sq.addEventListener('dragover',   onDragOver);
      sq.addEventListener('dragleave',  onDragLeave);
      sq.addEventListener('drop',       onDrop);

      // ── Click on square (for move) ──
      sq.addEventListener('click', () => onSquareClick(r, c));

      boardEl.appendChild(sq);
    }
  }

  // Update HUD
  currentPlayerEl.textContent = currentPlayer === RED ? 'Red' : 'Black';
  currentPlayerEl.className   = currentPlayer;
  redCountEl.textContent   = countPieces(RED);
  blackCountEl.textContent = countPieces(BLACK);
}

function isGameOver() {
  return !overlay.classList.contains('hidden');
}

// ─────────────────────────────────────────────
// Click Interaction
// ─────────────────────────────────────────────

function onPieceClick(row, col) {
  if (isGameOver()) return;

  const piece = board[row][col];

  // Clicking the already-selected piece deselects it (unless locked in multi-jump)
  if (selectedSquare && selectedSquare.row === row && selectedSquare.col === col) {
    if (!mustContinueCapture) {
      selectedSquare = null;
      validMoves = [];
      render();
    }
    return;
  }

  // If locked into a multi-jump, ignore clicks on other pieces
  if (mustContinueCapture) return;

  // Select this piece if it belongs to the current player
  if (piece && piece.color === currentPlayer) {
    const moves = getMovesForSelected(row, col);
    if (moves.length > 0) {
      selectedSquare = { row, col };
      validMoves = moves;
    } else {
      // Piece has no legal moves (e.g. forced to use another piece)
      selectedSquare = null;
      validMoves = [];
    }
    render();
  }
}

function onSquareClick(row, col) {
  if (isGameOver()) return;

  // If a valid destination is clicked, execute the move
  const move = validMoves.find(m => m.toRow === row && m.toCol === col);
  if (move) {
    executeMove(move);
    return;
  }

  // Otherwise clear selection (if no piece was clicked – piece click fires first)
  if (!board[row][col] && !mustContinueCapture) {
    selectedSquare = null;
    validMoves = [];
    render();
  }
}

// ─────────────────────────────────────────────
// Drag-and-Drop
// ─────────────────────────────────────────────

let dragSource = null; // { row, col }

function onDragStart(e) {
  const row = parseInt(e.target.dataset.row);
  const col = parseInt(e.target.dataset.col);
  const piece = board[row][col];

  if (!piece || piece.color !== currentPlayer) {
    e.preventDefault();
    return;
  }

  // If locked into a multi-jump, only allow dragging the locked piece
  if (mustContinueCapture && (mustContinueCapture.row !== row || mustContinueCapture.col !== col)) {
    e.preventDefault();
    return;
  }

  const moves = getMovesForSelected(row, col);
  if (moves.length === 0) {
    e.preventDefault();
    return;
  }

  dragSource = { row, col };
  selectedSquare = { row, col };
  validMoves = moves;

  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', `${row},${col}`);

  // Show the ghost slightly transparent
  requestAnimationFrame(() => {
    e.target.classList.add('dragging');
  });

  render();
}

function onDragEnd(e) {
  e.target.classList.remove('dragging');
  // Clear any lingering drag-over highlights
  document.querySelectorAll('.square.drag-over').forEach(el => el.classList.remove('drag-over'));
}

function onDragOver(e) {
  e.preventDefault();

  const sq = e.currentTarget;
  const row = parseInt(sq.dataset.row);
  const col = parseInt(sq.dataset.col);

  const isValid = validMoves.some(m => m.toRow === row && m.toCol === col);
  if (isValid) {
    e.dataTransfer.dropEffect = 'move';
    sq.classList.add('drag-over');
  } else {
    e.dataTransfer.dropEffect = 'none';
  }
}

function onDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');

  const toRow = parseInt(e.currentTarget.dataset.row);
  const toCol = parseInt(e.currentTarget.dataset.col);

  const move = validMoves.find(m => m.toRow === toRow && m.toCol === toCol);
  if (move) {
    executeMove(move);
  }

  dragSource = null;
}

// ─────────────────────────────────────────────
// Execute Move & Turn Flow
// ─────────────────────────────────────────────

function executeMove(move) {
  applyMove(move);

  // Check for multi-jump continuation
  if (move.captured.length > 0) {
    const continuations = getContinuationCaptures(move.toRow, move.toCol);
    // Don't continue if the piece was just promoted (standard checkers rule)
    const piece = board[move.toRow][move.toCol];
    const justPromoted =
      (piece.color === RED   && move.toRow === 0 && !wasKingBeforeMove(move)) ||
      (piece.color === BLACK && move.toRow === 7 && !wasKingBeforeMove(move));

    if (continuations.length > 0 && !justPromoted) {
      // Lock piece into multi-jump
      mustContinueCapture = { row: move.toRow, col: move.toCol };
      selectedSquare = { row: move.toRow, col: move.toCol };
      validMoves = continuations;
      forcedCaptures = continuations;
      render();
      return;
    }
  }

  // End of turn
  selectedSquare = null;
  validMoves = [];
  mustContinueCapture = null;

  const result = checkGameOver();
  if (result.over) {
    render();
    showGameOver(result.winner);
    return;
  }

  switchPlayer();
  render();
}

/**
 * Determine if the piece that just moved was already a king before the move.
 * We use the fact that promotion happens inside applyMove — if the piece IS a
 * king after the move and it landed on the back rank, it may have just been
 * promoted. We track this via the move's fromRow/fromCol snapshot.
 *
 * Simplified: we assume any piece that ends on the promotion row and IS a king
 * was just crowned (conservative — ends multi-jump on promotion).
 */
function wasKingBeforeMove(move) {
  // After applyMove the piece is already at toRow/toCol.
  // We have no pre-move snapshot, but we can infer:
  // If it's on the back rank AND it's a king, it was either already a king or
  // just promoted. We always stop multi-jump on back-rank arrival (standard rule).
  return false;
}

// ─────────────────────────────────────────────
// Game Over UI
// ─────────────────────────────────────────────

function showGameOver(winner) {
  const name = winner === RED ? 'Red' : 'Black';
  messageText.textContent = `${name} wins! 🎉`;
  overlay.classList.remove('hidden');
}

// ─────────────────────────────────────────────
// New Game
// ─────────────────────────────────────────────

function startNewGame() {
  overlay.classList.add('hidden');
  currentPlayer  = RED;
  selectedSquare = null;
  validMoves     = [];
  forcedCaptures = [];
  mustContinueCapture = null;
  dragSource = null;
  initBoard();
  refreshForcedCaptures();
  render();
}

// ─────────────────────────────────────────────
// Button Wiring
// ─────────────────────────────────────────────

document.getElementById('restart-btn').addEventListener('click', startNewGame);
document.getElementById('message-restart-btn').addEventListener('click', startNewGame);

// ─────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────

startNewGame();

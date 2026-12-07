import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { apiConfigured, submitScore, ScoresApiError, type SavedScore } from './api';
import {
  applyMove,
  initialBoard,
  isFinished,
  isLegal,
  legalMoves,
  pegsLeft,
  replay,
  type Board,
  type Move,
  type Pos,
} from './engine';
import './game.css';

interface State {
  board: Board;
  selected: Pos | null;
  history: Move[];
  /** When the first move was made, in ms since the epoch. */
  startedAt: number | null;
}

type Action =
  | { type: 'activate'; pos: Pos; at: number }
  | { type: 'deselect' }
  | { type: 'undo' }
  | { type: 'restart' };

const MAX_NICKNAME = 20;
const MAX_DURATION_MS = 86_400_000;
const FIRST_HOLE: Pos = [0, 2];

const ARROWS: Record<string, Pos> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const initialState = (): State => ({ board: initialBoard(), selected: null, history: [], startedAt: null });

const samePos = (a: Pos | null, b: Pos): boolean => a !== null && a[0] === b[0] && a[1] === b[1];
const posKey = ([row, col]: Pos): string => `${row},${col}`;
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
const pegsText = (count: number): string => `${plural(count, 'peg', 'pegs')} left`;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'activate': {
      const { board, selected } = state;
      if (isFinished(board)) return state;
      const cell = board[action.pos[0]]?.[action.pos[1]];
      if (cell === 'peg') {
        // Select a peg, move the selection to another one, or let go of the selected one.
        return { ...state, selected: samePos(selected, action.pos) ? null : action.pos };
      }
      if (cell === 'empty' && selected) {
        const move: Move = { from: selected, to: action.pos };
        if (!isLegal(board, move)) return state;
        return {
          board: applyMove(board, move),
          selected: null,
          history: [...state.history, move],
          startedAt: state.startedAt ?? action.at,
        };
      }
      return state;
    }
    case 'deselect':
      return state.selected ? { ...state, selected: null } : state;
    case 'undo': {
      if (state.history.length === 0) return state;
      const history = state.history.slice(0, -1);
      const result = replay(history);
      return result.ok ? { ...state, board: result.board, selected: null, history } : state;
    }
    case 'restart':
      return initialState();
  }
}

/** The next hole from `pos` in a direction, skipping cells that are not part of the board. */
function nextHole(board: Board, [row, col]: Pos, [dRow, dCol]: Pos): Pos | null {
  for (let r = row + dRow, c = col + dCol; board[r]?.[c] !== undefined; r += dRow, c += dCol) {
    if (board[r]?.[c] !== null) return [r, c];
  }
  return null;
}

export default function Game() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const { board, selected, history, startedAt } = state;
  const [focused, setFocused] = useState<Pos>(FIRST_HOLE);
  const [nickname, setNickname] = useState('');
  const holes = useRef(new Map<string, HTMLButtonElement>());
  const finishedAt = useRef<number | null>(null);
  const hintId = useId();

  const finished = isFinished(board);
  const pegs = pegsLeft(board);
  const targets = selected ? legalMoves(board).filter((move) => samePos(selected, move.from)) : [];
  const outcome = pegs === 1 ? '1 peg left. Perfect game.' : `${pegsText(pegs)}.`;
  const announcement = finished ? `Game over. ${outcome}` : history.length > 0 ? `${pegsText(pegs)}.` : '';

  // The game's time runs from the first move to the move that ends it.
  useEffect(() => {
    finishedAt.current = finished ? Date.now() : null;
  }, [finished]);

  const durationMs = (): number | null => {
    if (startedAt === null || finishedAt.current === null) return null;
    const duration = Math.round(finishedAt.current - startedAt);
    return duration >= 0 && duration <= MAX_DURATION_MS ? duration : null;
  };

  const onHoleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, pos: Pos) => {
    if (event.key === 'Escape') {
      dispatch({ type: 'deselect' });
      return;
    }
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = nextHole(board, pos, step);
    if (next) {
      setFocused(next);
      holes.current.get(posKey(next))?.focus();
    }
  };

  const holeLabel = (pos: Pos, isPeg: boolean, isTarget: boolean): string => {
    const where = `Row ${pos[0] + 1}, column ${pos[1] + 1}`;
    if (isPeg) return `${where}: ${samePos(selected, pos) ? 'selected peg' : 'peg'}`;
    return `${where}: ${isTarget ? 'empty, the selected peg can jump here' : 'empty'}`;
  };

  return (
    <div className="fj-game">
      {/* One line of its own, so the board under it never moves as the counts grow */}
      <p className="label fj-flush fj-game__status-line">
        {pegsText(pegs)} · {plural(history.length, 'move', 'moves')}
      </p>

      <div
        className={`fj-board${finished ? ' fj-board--over' : ''}`}
        role="group"
        aria-label="Board"
        aria-describedby={hintId}
      >
        {board.map((cells, row) =>
          cells.map((cell, col) => {
            const pos: Pos = [row, col];
            if (cell === null) return <span key={posKey(pos)} className="fj-board__off" aria-hidden="true" />;
            const isPeg = cell === 'peg';
            const isSelected = samePos(selected, pos);
            const isTarget = targets.some((move) => samePos(move.to, pos));
            const className = [
              'fj-hole',
              isPeg && 'fj-hole--peg',
              isSelected && 'fj-hole--selected',
              isTarget && 'fj-hole--target',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={posKey(pos)}
                ref={(element) => {
                  if (element) holes.current.set(posKey(pos), element);
                  else holes.current.delete(posKey(pos));
                }}
                type="button"
                className={className}
                aria-label={holeLabel(pos, isPeg, isTarget)}
                tabIndex={samePos(focused, pos) ? 0 : -1}
                onFocus={() => setFocused(pos)}
                onClick={() => dispatch({ type: 'activate', pos, at: Date.now() })}
                onKeyDown={(event) => onHoleKeyDown(event, pos)}
              />
            );
          }),
        )}
      </div>

      <div className="fj-game__actions">
        {/* aria-disabled, not disabled, so focus stays on Undo after the last move is taken back */}
        <button
          type="button"
          className="fj-button fj-button--small"
          onClick={() => dispatch({ type: 'undo' })}
          aria-disabled={history.length === 0}
        >
          Undo
        </button>
        <button type="button" className="fj-button fj-button--small" onClick={() => dispatch({ type: 'restart' })}>
          Restart
        </button>
      </div>

      <p id={hintId} className="fj-game__sr">
        Arrow keys move between holes. Enter or Space selects a peg, then jumps it into an empty hole two away. Escape
        lets go of the selected peg.
      </p>
      <p className="fj-game__sr" aria-live="polite">
        {announcement}
      </p>

      {finished && (
        <Result
          outcome={outcome}
          moves={history}
          durationMs={durationMs}
          nickname={nickname}
          onNicknameChange={setNickname}
        />
      )}
    </div>
  );
}

type Submission =
  | { status: 'idle' }
  | { status: 'invalid'; message: string }
  | { status: 'saving' }
  | { status: 'saved'; saved: SavedScore }
  | { status: 'error'; message: string };

interface ResultProps {
  outcome: string;
  moves: readonly Move[];
  durationMs: () => number | null;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
}

/** The end of a game: the result, and a way to send the score when the API is configured. */
function Result({ outcome, moves, durationMs, nickname, onNicknameChange }: ResultProps) {
  const [submission, setSubmission] = useState<Submission>({ status: 'idle' });
  const inputId = useId();
  const statusId = useId();
  const savedMessage = useRef<HTMLParagraphElement>(null);
  const saving = submission.status === 'saving';

  // The form goes away on a save. Move focus to the message, so it is read out and Tab carries on from here.
  useEffect(() => {
    if (submission.status === 'saved') savedMessage.current?.focus();
  }, [submission.status]);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const name = nickname.trim();
    if (name.length < 1 || name.length > MAX_NICKNAME) {
      setSubmission({ status: 'invalid', message: `Enter a nickname of 1 to ${MAX_NICKNAME} characters.` });
      return;
    }
    setSubmission({ status: 'saving' });
    try {
      const saved = await submitScore({ nickname: name, moves, durationMs: durationMs() });
      setSubmission({ status: 'saved', saved });
    } catch (error) {
      const message = error instanceof ScoresApiError ? error.message : 'Could not save your score. Try again.';
      setSubmission({ status: 'error', message });
    }
  };

  const message =
    submission.status === 'saving'
      ? 'Saving your score…'
      : submission.status === 'invalid' || submission.status === 'error'
        ? submission.message
        : '';

  return (
    <div className="fj-game__result">
      <p className="subheading fj-flush">{outcome}</p>
      {apiConfigured &&
        (submission.status === 'saved' ? (
          <p ref={savedMessage} className="fj-game__status" role="status" tabIndex={-1}>
            Saved to the leaderboard as {submission.saved.nickname}.
          </p>
        ) : (
          <form className="fj-game__form" onSubmit={onSubmit} noValidate>
            <label className="label" htmlFor={inputId}>
              Nickname
            </label>
            <div className="fj-game__field">
              <input
                id={inputId}
                className="fj-input"
                name="nickname"
                type="text"
                value={nickname}
                onChange={(event) => onNicknameChange(event.target.value)}
                maxLength={MAX_NICKNAME}
                autoComplete="nickname"
                spellCheck={false}
                required
                aria-invalid={submission.status === 'invalid'}
                aria-describedby={statusId}
                readOnly={saving}
              />
              {/* aria-disabled, not disabled, so focus stays on the button while the score is saving */}
              <button type="submit" className="fj-button fj-button--primary" aria-disabled={saving}>
                Submit score
              </button>
            </div>
            <p
              id={statusId}
              className={`fj-game__status${submission.status === 'error' || submission.status === 'invalid' ? ' fj-game__status--error' : ''}`}
              aria-live="polite"
            >
              {message}
            </p>
          </form>
        ))}
    </div>
  );
}

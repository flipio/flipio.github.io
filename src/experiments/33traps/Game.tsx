import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { apiConfigured, startGame, submitScore, ScoresApiError, type GameTicket, type SavedScore } from './api';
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
import { useTurnstile } from './turnstile';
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

/** Saving a game's score needs its ticket from the API: held, being asked for, or neither. */
type TicketState = { status: 'none' } | { status: 'requesting' } | { status: 'held'; ticket: GameTicket };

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
  const [ticket, setTicket] = useState<TicketState>({ status: 'none' });
  const holes = useRef(new Map<string, HTMLButtonElement>());
  const finishedAt = useRef<number | null>(null);
  // Counts the games played on this page, so a ticket that arrives after a restart is not taken for the new game.
  const gameNumber = useRef(0);
  const hintId = useId();
  const moveCount = history.length;

  const finished = isFinished(board);
  const pegs = pegsLeft(board);
  const targets = selected ? legalMoves(board).filter((move) => samePos(selected, move.from)) : [];
  const outcome = pegs === 1 ? '1 peg left. Perfect game.' : `${pegsText(pegs)}.`;
  const announcement = finished ? `Game over. ${outcome}` : history.length > 0 ? `${pegsText(pegs)}.` : '';

  // The game's time runs from the first move to the move that ends it.
  useEffect(() => {
    finishedAt.current = finished ? Date.now() : null;
  }, [finished]);

  // A game asks for its ticket at its first move. Only a change in the number of moves asks, so a failed request
  // is tried again at the next move or undo, and a ticket spent on a saved score is replaced at the next undo.
  useEffect(() => {
    if (!apiConfigured || moveCount === 0 || ticket.status !== 'none') return;
    const asked = gameNumber.current;
    const settle = (next: TicketState) => {
      if (gameNumber.current === asked) setTicket(next);
    };
    setTicket({ status: 'requesting' });
    startGame().then(
      (got) => settle({ status: 'held', ticket: got }),
      () => settle({ status: 'none' }),
    );
  }, [moveCount]);

  // A saved score spends its ticket. Only that ticket is dropped: a new game may already hold its own.
  const dropSpentTicket = (spent: GameTicket) => {
    setTicket((current) => (current.status === 'held' && current.ticket === spent ? { status: 'none' } : current));
  };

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

  // A new game needs a ticket of its own. A reply still on its way belongs to the old game and is ignored.
  const restart = () => {
    dispatch({ type: 'restart' });
    gameNumber.current += 1;
    setTicket({ status: 'none' });
  };

  // "Play again" goes away with the result box, so focus moves to the board's tab stop instead of being lost.
  const playAgain = () => {
    restart();
    holes.current.get(posKey(focused))?.focus();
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
        <button type="button" className="fj-button fj-button--small" onClick={restart}>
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
          onPlayAgain={playAgain}
          ticket={ticket}
          onSaved={dropSpentTicket}
        />
      )}
    </div>
  );
}

type Submission =
  | { status: 'idle' }
  | { status: 'invalid'; message: string }
  | { status: 'checking' }
  | { status: 'saving' }
  | { status: 'saved'; saved: SavedScore }
  | { status: 'error'; message: string };

interface ResultProps {
  outcome: string;
  moves: readonly Move[];
  durationMs: () => number | null;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  onPlayAgain: () => void;
  ticket: TicketState;
  /** The score was saved with `spent`, which cannot save another. */
  onSaved: (spent: GameTicket) => void;
}

/**
 * The end of a game: the result, a way to send the score when the API is configured and the game holds its ticket,
 * and a new game.
 */
function Result({
  outcome,
  moves,
  durationMs,
  nickname,
  onNicknameChange,
  onPlayAgain,
  ticket,
  onSaved,
}: ResultProps) {
  const [submission, setSubmission] = useState<Submission>({ status: 'idle' });
  const savedMessage = useRef<HTMLParagraphElement>(null);
  const saving = submission.status === 'saving';

  // The form goes away on a save. Move focus to the message, so it is read out and Tab carries on from here.
  useEffect(() => {
    if (submission.status === 'saved') savedMessage.current?.focus();
  }, [submission.status]);

  return (
    <div className="fj-game__result">
      <p className="subheading fj-flush">{outcome}</p>
      {apiConfigured &&
        (submission.status === 'saved' ? (
          <p ref={savedMessage} className="fj-game__status" role="status" tabIndex={-1}>
            Saved to the leaderboard as {submission.saved.nickname}.
          </p>
        ) : ticket.status === 'held' ? (
          <ScoreForm
            ticket={ticket.ticket}
            moves={moves}
            durationMs={durationMs}
            nickname={nickname}
            onNicknameChange={onNicknameChange}
            submission={submission}
            onSubmissionChange={setSubmission}
            onSaved={onSaved}
          />
        ) : ticket.status === 'none' ? (
          <p className="fj-game__status">This score cannot be saved right now.</p>
        ) : null)}
      {/* aria-disabled, not disabled, so focus stays on the button while the score is saving */}
      <button
        type="button"
        className="fj-button fj-game__again"
        aria-disabled={saving}
        onClick={() => {
          if (!saving) onPlayAgain();
        }}
      >
        Play again
      </button>
    </div>
  );
}

interface ScoreFormProps {
  ticket: GameTicket;
  moves: readonly Move[];
  durationMs: () => number | null;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  submission: Submission;
  onSubmissionChange: (submission: Submission) => void;
  onSaved: (spent: GameTicket) => void;
}

/**
 * The nickname form. Cloudflare's browser check runs for as long as it is on screen: a submission first takes a
 * token from it, then sends the score with the game's ticket.
 */
function ScoreForm({
  ticket,
  moves,
  durationMs,
  nickname,
  onNicknameChange,
  submission,
  onSubmissionChange,
  onSaved,
}: ScoreFormProps) {
  const check = useTurnstile(ticket.siteKey);
  const inputId = useId();
  const statusId = useId();
  const mounted = useRef(true);
  const busy = submission.status === 'checking' || submission.status === 'saving';

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const name = nickname.trim();
    if (name.length < 1 || name.length > MAX_NICKNAME) {
      onSubmissionChange({ status: 'invalid', message: `Enter a nickname of 1 to ${MAX_NICKNAME} characters.` });
      return;
    }

    onSubmissionChange({ status: 'checking' });
    let turnstileToken: string;
    try {
      turnstileToken = await check.token();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save your score. Try again.';
      if (mounted.current) onSubmissionChange({ status: 'error', message });
      return;
    }
    // The form went away while the check ran ("Play again" or "Restart"): nothing is sent.
    if (!mounted.current) return;

    onSubmissionChange({ status: 'saving' });
    try {
      const saved = await submitScore({
        nickname: name,
        moves,
        durationMs: durationMs(),
        ticket: ticket.ticket,
        turnstileToken,
      });
      onSubmissionChange({ status: 'saved', saved });
      onSaved(ticket);
    } catch (error) {
      // The token is spent, or may be: the next submission needs a new one.
      check.renew();
      const message = error instanceof ScoresApiError ? error.message : 'Could not save your score. Try again.';
      onSubmissionChange({ status: 'error', message });
    }
  };

  const message =
    submission.status === 'checking'
      ? check.asking
        ? 'Complete the check above to save your score.'
        : 'Checking your browser…'
      : submission.status === 'saving'
        ? 'Saving your score…'
        : submission.status === 'invalid' || submission.status === 'error'
          ? submission.message
          : '';

  return (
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
          readOnly={busy}
        />
        {/* aria-disabled, not disabled, so focus stays on the button while the check runs and the score saves */}
        <button type="submit" className="fj-button fj-button--primary" aria-disabled={busy}>
          Submit score
        </button>
      </div>
      {/* Cloudflare's widget. It takes no room until it needs the player to do something. */}
      <div ref={check.container} className={`fj-game__check${check.asking ? ' fj-game__check--asking' : ''}`} />
      <p
        id={statusId}
        className={`fj-game__status${submission.status === 'error' || submission.status === 'invalid' ? ' fj-game__status--error' : ''}`}
        aria-live="polite"
      >
        {message}
      </p>
    </form>
  );
}

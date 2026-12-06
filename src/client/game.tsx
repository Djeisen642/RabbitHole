import './fonts';
import './index.css';

import {
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import type { PuzzleResponse } from '../shared/api';
import type { ClueKind } from '../shared/game/rules';
import type { BunnyControls } from './bunny/bunny';
import { BunnyStage } from './components/BunnyStage';
import { ChoiceBox } from './components/ChoiceBox';
import { Clue } from './components/Clue';
import { GuessBox } from './components/GuessBox';
import { HowToPlay } from './components/HowToPlay';
import { Offer } from './components/Offer';
import { OlderPuzzle } from './components/OlderPuzzle';
import { PostCard } from './components/PostCard';
import { Result, ResultActions } from './components/Result';
import { Tunnel } from './components/Tunnel';
import { ApiError, fetchPuzzle, sendChoices, sendGuess } from './lib/api';
import { CLUE_LABELS, guessAnnouncement } from './lib/clue-text';
import { streakLabel } from './lib/format';
import { trackVisualViewport } from './lib/viewport';
import { shortDate } from '../shared/game/day';

export const App = () => {
  const [puzzle, setPuzzle] = useState<PuzzleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Read out after each guess; see guessAnnouncement.
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const [freshFrom, setFreshFrom] = useState(Number.POSITIVE_INFINITY);
  // Clues the player opened or closed by hand; the rest follow the default
  // (only the newest open while playing, all closed at the end).
  const [toggled, setToggled] = useState<Partial<Record<ClueKind, boolean>>>(
    {}
  );
  // A round already solved when it loaded starts with the bunny down the
  // hole. Only loads set this; a live solve dives in on its own.
  const [solvedOnLoad, setSolvedOnLoad] = useState(false);
  const [howTo, setHowTo] = useState(false);
  // The how-to card opens by itself once per page load at most, so a
  // reload after a 409 doesn't pop it up again.
  const howToShown = useRef(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const bunny = useRef<BunnyControls | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLElement>(null);
  const scrollAfterGuess = useRef(false);
  // Set by a guess or an offer answer; see the focus effect below.
  const recoverFocus = useRef(false);
  const onBunny = useCallback((controls: BunnyControls | null) => {
    bunny.current = controls;
  }, []);
  // Stable between renders so GuessBox doesn't refetch suggestions every
  // time `busy` or `notice` changes.
  const guessed = useMemo(
    () => puzzle?.guesses.map((g) => g.name) ?? [],
    [puzzle]
  );

  const load = useCallback((next: PuzzleResponse) => {
    setPuzzle(next);
    setSolvedOnLoad(next.status === 'solved');
    // A first-timer who has already guessed (and reloaded) knows the
    // basics; they can still open the card from the "?".
    if (
      !howToShown.current &&
      next.firstTime &&
      next.status === 'playing' &&
      next.guesses.length === 0
    ) {
      howToShown.current = true;
      setHowTo(true);
    }
  }, []);

  const closeHowTo = useCallback(() => {
    setHowTo(false);
    helpButton.current?.focus();
  }, []);

  useEffect(() => {
    fetchPuzzle()
      .then(load)
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'Could not load the puzzle.');
      });
  }, [load]);

  useEffect(() => {
    const el = shell.current;
    return el ? trackVisualViewport(el) : undefined;
  }, []);

  // A guess or an answer to the offer can remove the control that had
  // focus (the guess box when the round ends, a picked option, the offer's
  // buttons). Then focus goes to the result's heading or the next control,
  // instead of falling back to the top of the page for keyboard and screen
  // reader users. Focus that is still on a control is left alone.
  useEffect(() => {
    if (!puzzle || !recoverFocus.current) return;
    recoverFocus.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target =
      puzzle.status === 'playing'
        ? document.querySelector<HTMLElement>(
            '.rh-dock input, .rh-dock .rh-choice:not(:disabled)'
          )
        : document.querySelector<HTMLElement>('.rh-result h2');
    target?.focus({ preventScroll: true });
  }, [puzzle]);

  // After a guess, bring the new clue (just above the guess box) into view;
  // after the last one, go back up to the result.
  useEffect(() => {
    const el = scroller.current;
    if (!scrollAfterGuess.current || !el || !puzzle) return;
    scrollAfterGuess.current = false;
    const top = puzzle.status === 'playing' ? el.scrollHeight : 0;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches;
    el.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  }, [puzzle]);

  const onGuess = useCallback(
    async (name: string): Promise<boolean> => {
      if (!puzzle) return false;
      setBusy(true);
      setNotice(null);
      try {
        const next = await sendGuess({ guess: name, date: puzzle.date });
        const shownBefore = puzzle.result?.clues.length ?? puzzle.clues.length;
        setFreshFrom(shownBefore);
        scrollAfterGuess.current = true;
        recoverFocus.current = true;
        setPuzzle(next);
        setSaid(guessAnnouncement(next));
        const last = next.guesses[next.guesses.length - 1];
        if (next.status === 'solved') {
          void bunny.current
            ?.play('perk')
            .then(() => bunny.current?.play('dive'));
        } else if (last && !last.correct) {
          const wrong = next.guesses.filter((g) => !g.correct).length;
          void bunny.current?.play(wrong % 2 === 1 ? 'droop' : 'thump');
        }
        return true;
      } catch (e: unknown) {
        setNotice(
          e instanceof Error ? e.message : 'That guess did not go through.'
        );
        // 409: the day rolled over or another tab guessed first. Either way
        // the round on screen is stale, so show the server's copy.
        if (e instanceof ApiError && e.status === 409)
          void fetchPuzzle()
            .then(load)
            .catch(() => undefined);
        void bunny.current?.play('thump');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [puzzle, load]
  );

  const onOffer = useCallback(
    async (accept: boolean): Promise<void> => {
      if (!puzzle) return;
      setBusy(true);
      setNotice(null);
      try {
        const next = await sendChoices({ accept, date: puzzle.date });
        recoverFocus.current = true;
        setPuzzle(next);
      } catch (e: unknown) {
        setNotice(e instanceof Error ? e.message : 'That did not go through.');
        if (e instanceof ApiError && e.status === 409)
          void fetchPuzzle()
            .then(load)
            .catch(() => undefined);
      } finally {
        setBusy(false);
      }
    },
    [puzzle, load]
  );

  const done = puzzle !== null && puzzle.status !== 'playing';
  const clues = puzzle ? (puzzle.result?.clues ?? puzzle.clues) : [];
  const wonAt = puzzle ? puzzle.guesses.findIndex((g) => g.correct) : -1;
  const nextKind = puzzle && !done ? puzzle.clueKinds[clues.length] : undefined;
  const newest = clues[clues.length - 1]?.kind;
  const streak = puzzle ? streakLabel(puzzle) : null;

  return (
    <div className="rh-app" ref={shell}>
      <header className="rh-top" inert={howTo}>
        <BunnyStage
          onReady={onBunny}
          ready={puzzle !== null || error !== null}
          inHole={solvedOnLoad}
          lost={puzzle?.status === 'failed'}
        />
        <div className="rh-top-info">
          <div className="rh-title-row">
            <h1 className="rh-wordmark">
              <b>r/</b>abbit_hole
            </h1>
            <button
              ref={helpButton}
              type="button"
              className="rh-help"
              aria-label="How to play"
              aria-haspopup="dialog"
              onClick={() => {
                setHowTo(true);
              }}
            >
              {/* Drawn rather than typed: a "?" glyph sits off center by an
                  amount that depends on the font and when it loads. */}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8.9 8.9a3.1 3.1 0 1 1 4.3 2.9c-.8.35-1.2.95-1.2 1.8v.6" />
                <circle cx="12" cy="17.2" r="1.25" />
              </svg>
            </button>
          </div>
          {puzzle ? (
            <>
              <p className="rh-top-meta">
                #{puzzle.number}
                <span aria-hidden="true"> · </span>
                {shortDate(puzzle.date)}
                {streak ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {streak}
                  </>
                ) : null}
              </p>
              <Tunnel
                max={puzzle.maxGuesses}
                used={puzzle.guesses.length}
                wonAt={wonAt >= 0 ? wonAt : null}
              />
            </>
          ) : null}
        </div>
      </header>

      <div className="rh-body">
        <main className="rh-scroll" ref={scroller} inert={howTo}>
          {error ? (
            <p className="rh-error" role="alert">
              {error}
            </p>
          ) : !puzzle ? (
            <p className="rh-muted">Digging up today’s post…</p>
          ) : (
            <>
              {puzzle.today ? <OlderPuzzle today={puzzle.today} /> : null}
              {done && puzzle.result ? (
                <Result
                  result={puzzle.result}
                  solved={puzzle.status === 'solved'}
                  clueCount={puzzle.clueKinds.length}
                />
              ) : null}
              <PostCard
                post={puzzle.post}
                answer={puzzle.result?.answer ?? null}
              />
              {clues.length > 0 ? (
                <div className="rh-clues">
                  {clues.map((clue, i) => (
                    <Clue
                      key={clue.kind}
                      clue={clue}
                      layer={i + 1}
                      open={
                        toggled[clue.kind] ?? (!done && clue.kind === newest)
                      }
                      fresh={i >= freshFrom}
                      onToggle={() => {
                        setToggled((t) => ({
                          ...t,
                          [clue.kind]: !(
                            t[clue.kind] ??
                            (!done && clue.kind === newest)
                          ),
                        }));
                      }}
                    />
                  ))}
                </div>
              ) : null}
              {puzzle.guesses.length > 0 ? (
                <ul className="rh-guesses" aria-label="Your guesses">
                  {puzzle.guesses.map((g, i) =>
                    g.skipped ? (
                      <li key={i} className="skipped">
                        skipped
                      </li>
                    ) : (
                      <li key={i} className={g.correct ? 'right' : ''}>
                        r/{g.name}
                        <span className="rh-sr-only">
                          {g.correct ? ', right' : ', wrong'}
                        </span>
                      </li>
                    )
                  )}
                </ul>
              ) : null}
            </>
          )}
        </main>

        {puzzle ? (
          <footer className="rh-dock" inert={howTo}>
            {notice ? (
              <p className="rh-error" role="alert">
                {notice}
              </p>
            ) : null}
            {done && puzzle.result ? (
              <ResultActions result={puzzle.result} />
            ) : !puzzle.username ? (
              <p className="rh-hint">Log in to Reddit to make a guess.</p>
            ) : puzzle.choices ? (
              <ChoiceBox
                options={puzzle.choices}
                guesses={puzzle.guesses}
                disabled={busy}
                guessesLeft={puzzle.guessesLeft}
                nextClue={nextKind ? CLUE_LABELS[nextKind] : null}
                onGuess={onGuess}
              />
            ) : (
              <>
                {puzzle.offer ? (
                  <Offer
                    disabled={busy}
                    onAnswer={(accept) => {
                      void onOffer(accept);
                    }}
                  />
                ) : puzzle.typingIntro && puzzle.guesses.length === 0 ? (
                  // Shown until the first guess; the offer goes first
                  // because saying no to it leads here anyway.
                  <p className="rh-typing-intro">
                    No more list from here. Start typing a subreddit name, then
                    tap it in the suggestions.
                  </p>
                ) : null}
                <GuessBox
                  disabled={busy}
                  guessed={guessed}
                  guessesLeft={puzzle.guessesLeft}
                  nextClue={nextKind ? CLUE_LABELS[nextKind] : null}
                  onGuess={onGuess}
                />
              </>
            )}
          </footer>
        ) : null}
        {howTo ? <HowToPlay onClose={closeHowTo} /> : null}
        {/* Always in the page, so screen readers pick up each change. */}
        <p className="rh-sr-only" role="status">
          {said}
        </p>
      </div>
    </div>
  );
};

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);

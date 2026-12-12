import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, SubmitEvent } from 'react';
import { SKIP_GUESS, normalizeSubreddit } from '../../shared/game/rules';
import { searchQuery } from '../../shared/search';
import { fetchSuggestions } from '../lib/api';
import { HintRow } from './HintRow';

/**
 * The guess input, docked at the bottom of the screen. Suggests a few
 * matching communities once two letters are typed, in a list that opens
 * upward over the clues; the full list of answers is never shown.
 */
export function GuessBox({
  disabled,
  guessed,
  guessesLeft,
  nextClue,
  onGuess,
}: {
  disabled: boolean;
  guessed: readonly string[];
  guessesLeft: number;
  /** What a wrong guess digs up next, or null on the last guess. */
  nextClue: string | null;
  onGuess: (name: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState('');
  // Suggestions, remembered with the query they answer.
  const [found, setFound] = useState<{
    query: string;
    names: string[];
    more: boolean;
  }>({ query: '', names: [], more: false });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // Word breaks are kept, so "mech key" can match MechanicalKeyboards.
  const query = searchQuery(value);
  const options = found.query === query ? found.names : [];
  const more = found.query === query && found.more;

  useEffect(() => {
    if (normalizeSubreddit(query).length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchSuggestions(query, controller.signal)
        .then(({ names, more }) => {
          const seen = new Set(guessed.map(normalizeSubreddit));
          setFound({
            query,
            names: names.filter((n) => !seen.has(normalizeSubreddit(n))),
            more,
          });
          setActive(-1);
        })
        .catch(() => {
          // Aborted or offline: keep whatever was shown.
        });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, guessed]);

  async function submit(name: string): Promise<void> {
    const guess = name.trim();
    if (guess === '' || disabled) return;
    setOpen(false);
    const ok = await onGuess(guess);
    if (ok) {
      setValue('');
      inputRef.current?.focus();
    }
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const chosen =
      options[active] ?? (options.length === 1 ? options[0] : undefined);
    void submit(chosen ?? value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (!open || options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && options.length > 0 && !disabled;
  const activeId = active >= 0 ? `${listId}-${active}` : undefined;

  return (
    <form className="rh-guess" onSubmit={onSubmit} autoComplete="off">
      <label htmlFor={`${listId}-input`} className="rh-sr-only">
        Which community is this from?
      </label>
      <div className="rh-guess-row">
        <input
          ref={inputRef}
          id={`${listId}-input`}
          className="rh-input"
          placeholder="r/ which community?"
          value={value}
          disabled={disabled}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          {...(activeId ? { 'aria-activedescendant': activeId } : {})}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setOpen(false);
            }, 150);
          }}
          onKeyDown={onKeyDown}
        />
        <button
          type="submit"
          className="rh-button"
          disabled={disabled || value.trim() === ''}
        >
          Guess
        </button>
        {showList ? (
          <ul className="rh-suggest" id={listId} role="listbox">
            {options.map((name, i) => (
              <li
                key={name}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  void submit(name);
                }}
              >
                r/{name}
              </li>
            ))}
            {more ? (
              <li
                className="rh-suggest-more"
                role="presentation"
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
              >
                Type more to narrow these down
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
      <HintRow
        guessesLeft={guessesLeft}
        nextClue={nextClue}
        disabled={disabled}
        onSkip={() => {
          void onGuess(SKIP_GUESS);
        }}
      />
    </form>
  );
}

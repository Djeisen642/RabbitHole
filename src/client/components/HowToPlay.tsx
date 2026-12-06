import { useEffect, useId, useRef } from 'react';

/**
 * How to play, in three short lines. Opens by itself for a player who has never
 * finished a round (the server decides, from their history, since local
 * storage may not last in Reddit's web view) and from the "?" in the
 * header. It covers the post and the dock but not the header, so the bunny
 * stays in view.
 */
export function HowToPlay({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
      // The card has one control, so Tab stays on it (the rest is inert).
      if (event.key === 'Tab') {
        event.preventDefault();
        button.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="rh-howto-shade">
      <section
        className="rh-howto"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>How to play</h2>
        <p>Here&apos;s a real Reddit post. Which subreddit is it from?</p>
        <p>Guess wrong and you dig up a clue. Fewer clues, better score.</p>
        <p>There&apos;s a new puzzle every day.</p>
        <button
          ref={button}
          type="button"
          className="rh-button"
          onClick={onClose}
        >
          Got it
        </button>
      </section>
    </div>
  );
}

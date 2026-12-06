import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { JoinOffer, RoundResult } from '../../shared/api';
import { ApiError, sendJoin } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { fitFontSize, nameParts } from '../lib/format';
import { onReddit, toast, visit } from '../lib/platform';

/** End of round: the answer, the score, what others guessed, and the comments. */
export function Result({
  result,
  solved,
  clueCount,
}: {
  result: RoundResult;
  solved: boolean;
  clueCount: number;
}) {
  const headline = solved
    ? result.score === 0
      ? 'Straight down the hole, no clues needed.'
      : `Found it with ${result.score ?? 0} of ${clueCount} clues.`
    : 'Out of guesses. This one stayed buried.';

  return (
    <section className="rh-result">
      <div className="rh-result-head">
        <div>
          <AnswerTitle name={result.answer} />
          <p className="rh-result-line">{headline}</p>
        </div>
        {result.avatarUrl ? (
          <img
            className="rh-avatar"
            src={result.avatarUrl}
            alt="Your snoovatar"
          />
        ) : null}
      </div>
      {result.credit ? <Credit credit={result.credit} /> : null}

      <div className="rh-chart">
        <h3 className="rh-section-title">What others guessed</h3>
        {result.wrongGuesses.length === 0 ? (
          <p className="rh-muted" style={{ margin: 0, fontSize: 14 }}>
            No wrong guesses yet today.
          </p>
        ) : (
          result.wrongGuesses.map((bar) => (
            <div className="rh-bar" key={bar.name}>
              <span className="name">r/{bar.name}</span>
              <span className="rh-muted">{bar.percent}%</span>
              <span className="fill" aria-hidden="true">
                <span style={{ width: `${Math.max(3, bar.percent)}%` }} />
              </span>
            </div>
          ))
        )}
        <p className="rh-muted" style={{ margin: 0, fontSize: 13 }}>
          {result.players} {result.players === 1 ? 'player' : 'players'} today
        </p>
      </div>
      {result.join ? <JoinRow offer={result.join} /> : null}
      {result.postUrl ? <CommentsLink url={result.postUrl} /> : null}
    </section>
  );
}

const TITLE_MAX = 26;
// Small enough that the longest community name Reddit allows (21 letters)
// fits beside the avatar on a 320px phone.
const TITLE_MIN = 14;

/**
 * The answer as the card's title. A long name shrinks to fit on one line
 * rather than breaking mid-word (r/hypotheticalsituation used to split into
 * "hypothetical / situation", which reads as another name). Only if it is
 * still too wide at the smallest size does it wrap, and then only after an
 * underscore, or anywhere as a last resort.
 */
function AnswerTitle({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lastWidth = -1;
    const fit = (force: boolean): void => {
      // The card keeps the title's width whatever its contents (see
      // .rh-result), so it can be read before anything changes.
      const width = el.clientWidth;
      if (width <= 0 || (!force && width === lastWidth)) return;
      lastWidth = width;
      // Measure on one line with the underscore breaks switched off: the
      // browser still breaks at a <wbr> under nowrap, which made a long name
      // look as if it fitted at full size.
      el.classList.add('rh-fit-measure');
      el.style.fontSize = `${TITLE_MAX}px`;
      const size = fitFontSize(el.scrollWidth, width, TITLE_MAX, TITLE_MIN);
      el.style.fontSize = `${size}px`;
      el.classList.toggle('rh-fit-measure', el.scrollWidth <= width);
    };
    const refit = (): void => {
      fit(true);
    };
    fit(true);
    const observer = new ResizeObserver(() => {
      fit(false);
    });
    observer.observe(el);
    // The display font may arrive after the first fit and change the width.
    void document.fonts.ready.then(refit);
    document.fonts.addEventListener('loadingdone', refit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', refit);
    };
  }, [name]);

  return (
    // Focusable so focus can land here when the round ends.
    <h2 ref={ref} tabIndex={-1}>
      <span className="rh-sr-only">It was </span>
      <b>r/</b>
      {nameParts(name).map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </h2>
  );
}

/**
 * Who wrote today's post and its top comment, linked back to both, so the
 * people whose words made the puzzle get the credit.
 */
function Credit({ credit }: { credit: NonNullable<RoundResult['credit']> }) {
  const { postAuthor, commentAuthor, commentUrl, topPostUrl, topPostAuthor } =
    credit;
  // Each link is kept on one line with the punctuation after it, so a comma
  // or period can't wrap onto a line of its own.
  const parts: { url: string; label: string }[] = [
    {
      url: credit.postUrl,
      label: postAuthor ? `a post by u/${postAuthor}` : 'today’s post',
    },
  ];
  if (commentUrl)
    parts.push({
      url: commentUrl,
      label: commentAuthor
        ? `the top comment by u/${commentAuthor}`
        : 'its top comment',
    });
  if (topPostUrl)
    parts.push({
      url: topPostUrl,
      label: topPostAuthor
        ? `the all-time top post by u/${topPostAuthor}`
        : 'the all-time top post',
    });
  return (
    <p className="rh-credit rh-muted">
      From{' '}
      {parts.map((part, i) => (
        <Fragment key={part.url}>
          {i === 0
            ? null
            : i === parts.length - 1 && i > 1
              ? ' and '
              : ' with '}
          <span className="rh-nobreak">
            <OutLink url={part.url}>{part.label}</OutLink>
            {i === parts.length - 1 ? '.' : ','}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/**
 * "Join r/abbit_hole" so tomorrow's puzzle shows up in the player's feed.
 * Players who joined through the game see a thank-you instead.
 */
function JoinRow({ offer }: { offer: JoinOffer }) {
  const [state, setState] = useState<'idle' | 'busy' | 'joined'>(
    offer.joined ? 'joined' : 'idle'
  );
  if (state === 'joined')
    return (
      <p className="rh-join rh-muted" role="status">
        You’re in r/{offer.community}. A new puzzle drops at midnight Eastern.
      </p>
    );
  return (
    <p className="rh-join rh-muted">
      A new puzzle drops every midnight Eastern.{' '}
      <button
        type="button"
        className="rh-link"
        disabled={state === 'busy'}
        onClick={() => {
          setState('busy');
          sendJoin().then(
            () => {
              setState('joined');
            },
            (error: unknown) => {
              setState('idle');
              toast(
                error instanceof ApiError
                  ? error.message
                  : 'Couldn’t join just now.'
              );
            }
          );
        }}
      >
        Join r/{offer.community}
      </button>{' '}
      to see it in your feed.
    </p>
  );
}

/** Off to the post's comments, where the day's guesses get talked over. */
function CommentsLink({ url }: { url: string }) {
  return (
    <OutLink url={url} className="rh-comments">
      See how others did
    </OutLink>
  );
}

/**
 * A link out of the game. Inside Reddit's webview a plain link can't leave
 * the post, so there a click navigates through Devvit instead. It stays an
 * <a> either way (not a <button>): a button is laid out as one box, so a
 * credit link that wraps pushed the comma or period after it to the far
 * right of the card.
 */
function OutLink({
  url,
  className,
  children,
}: {
  url: string;
  className?: string;
  children: ReactNode;
}) {
  const classes = className ? `rh-link ${className}` : 'rh-link';
  return (
    <a
      className={classes}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        if (!onReddit) return;
        event.preventDefault();
        visit(url);
      }}
    >
      {children}
    </a>
  );
}

/**
 * The end-of-round buttons, docked at the bottom like the guess box. The
 * share text only appears when copying fails, so it can be selected by hand.
 */
export function ResultActions({ result }: { result: RoundResult }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyResult(): Promise<void> {
    if (await copyText(result.shareText)) {
      setCopy('copied');
      toast('Copied. Paste it in the comments.');
    } else {
      setCopy('failed');
      toast('Couldn’t copy. Select the text to copy it.');
    }
  }

  return (
    <div className="rh-result-actions">
      {copy === 'failed' ? (
        <textarea
          className="rh-share"
          readOnly
          rows={4}
          value={result.shareText}
          aria-label="Your result, without spoilers"
          onFocus={(e) => {
            e.target.select();
          }}
        />
      ) : null}
      {onReddit ? (
        <button
          type="button"
          className="rh-button"
          onClick={() => {
            visit(result.visitUrl);
          }}
        >
          <span className="rh-ellipsis">Visit r/{result.answer}</span>
        </button>
      ) : (
        <a
          className="rh-button"
          href={result.visitUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="rh-ellipsis">Visit r/{result.answer}</span>
        </a>
      )}
      <button
        type="button"
        className="rh-button quiet"
        onClick={() => {
          void copyResult();
        }}
      >
        {copy === 'copied'
          ? 'Copied'
          : copy === 'failed'
            ? 'Couldn’t copy'
            : 'Copy result'}
      </button>
    </div>
  );
}

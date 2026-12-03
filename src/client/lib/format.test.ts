import { describe, expect, it } from 'vitest';
import { streakLabel, fitFontSize, nameParts } from './format';

const streak = { current: 2, best: 5 };

describe('streakLabel', () => {
  it("shows the current streak on today's puzzle", () => {
    expect(streakLabel({ streak, today: null })).toBe('2 day streak');
  });

  it('shows nothing without a current streak', () => {
    expect(streakLabel({ streak: { current: 0, best: 5 }, today: null })).toBe(
      null
    );
  });

  it("hides the streak on an older day's puzzle", () => {
    expect(streakLabel({ streak, today: { number: 3, url: null } })).toBe(null);
  });
});

describe('fitFontSize', () => {
  it('keeps the largest size when the text fits', () => {
    expect(fitFontSize(200, 260, 26, 16)).toBe(26);
  });

  it('shrinks in proportion to fit the width', () => {
    // 21 characters measuring 320px at 26px, with 260px to fit into.
    expect(fitFontSize(320, 260, 26, 16)).toBe(21);
  });

  it('stops at the smallest size and lets the caller wrap', () => {
    expect(fitFontSize(600, 200, 26, 16)).toBe(16);
  });

  it('keeps the largest size before anything is measured', () => {
    expect(fitFontSize(0, 0, 26, 16)).toBe(26);
  });
});

describe('nameParts', () => {
  it('leaves a name without underscores whole', () => {
    expect(nameParts('hypotheticalsituation')).toEqual([
      'hypotheticalsituation',
    ]);
  });

  it('splits only after underscores', () => {
    expect(nameParts('abbit_hole_dev')).toEqual(['abbit_', 'hole_', 'dev']);
  });

  it('does not split a trailing underscore off', () => {
    expect(nameParts('name_')).toEqual(['name_']);
  });
});

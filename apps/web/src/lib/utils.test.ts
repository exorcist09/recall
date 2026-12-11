import { describe, expect, test } from 'bun:test';
import { cn } from './utils';

describe('web utilities', () => {
  test('cn merges Tailwind utility classes predictably', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });
});

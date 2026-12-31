import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Avatar } from './Avatar';
import { getAvatarColors, getInitial } from './avatar-look';

describe('the initial', () => {
  it.each([
    ['Chị Hai', 'H'],
    ['Bà Thử', 'T'],
    ['cô ánh', 'Á'],
    ['Bác Đức', 'Đ'],
    ['quan-tri-thu', 'Q'],
    ['  Bà   Thử  ', 'T'],
    ['Bé Na 2', 'N'],
    ['Bé Na (út)', 'Ú'],
    ['Chú 🎉 Tư 🎉', 'T'],
  ])('of "%s" is "%s"', (name, initial) => {
    expect(getInitial(name)).toBe(initial);
  });

  it('keeps the marks of a letter that is typed in parts', () => {
    expect(getInitial('Cô Ánh'.normalize('NFD'))).toBe('Á');
  });

  it.each(['123', '🎉', '', '  '])('is missing in "%s"', (name) => {
    expect(getInitial(name)).toBeNull();
  });
});

describe('the colors', () => {
  it('are the same for the same name, however it was typed', () => {
    expect(getAvatarColors('Cô Ánh'.normalize('NFD'))).toBe(
      getAvatarColors(' Cô Ánh '),
    );
  });

  it('use all eight pairs', () => {
    const names = Array.from({ length: 200 }, (_, index) => `Thử ${index}`);

    expect(new Set(names.map(getAvatarColors)).size).toBe(8);
  });
});

describe('Avatar', () => {
  it('shows the initial, which screen readers do not hear', () => {
    render(<Avatar name="Chị Hai" />);

    expect(screen.getByText('H')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows a person for a name without a letter', () => {
    const { container } = render(<Avatar name="123" />);

    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container).toHaveTextContent('');
  });
});

const COLORS = [
  'bg-avatar-violet text-avatar-violet-letter',
  'bg-avatar-peach text-avatar-peach-letter',
  'bg-avatar-rose text-avatar-rose-letter',
  'bg-avatar-green text-avatar-green-letter',
  'bg-avatar-blue text-avatar-blue-letter',
  'bg-avatar-teal text-avatar-teal-letter',
  'bg-avatar-yellow text-avatar-yellow-letter',
  'bg-avatar-orchid text-avatar-orchid-letter',
] as const;

/**
 * The first letter of the last word that has one, in upper case and with its marks: "Chị Hai" gives "H", "Bé Na 2"
 * gives "N". `null` for a name without a letter.
 */
export function getInitial(name: string): string | null {
  const words = name.normalize('NFC').split(/\s+/u);
  const word = words.filter((each) => /\p{L}/u.test(each)).at(-1);
  const letter = word?.match(/\p{L}\p{M}*/u)?.[0];
  return letter?.toLocaleUpperCase('vi') ?? null;
}

/** The colors of a person. They come from the name only, so they are the same everywhere (#172). */
export function getAvatarColors(name: string): string {
  let sum = 0;
  for (const letter of name.normalize('NFC').trim()) {
    sum = (sum * 31 + letter.codePointAt(0)!) >>> 0;
  }
  return COLORS[sum % COLORS.length]!;
}

/**
 * Small, deliberately conservative name filter for group and display names (other people see them).
 * Matches whole words after undoing common character swaps, so "Scunthorpe" and "class" pass.
 */
const BLOCKED = [
  'fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'cunt', 'dick', 'dickhead', 'cock',
  'pussy', 'asshole', 'bastard', 'whore', 'slut', 'twat', 'wanker', 'prick', 'porn', 'nazi', 'hitler',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'spic', 'chink', 'kike', 'tranny', 'rape', 'rapist',
];

const SWAPS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

function words(text: string): string[] {
  const plain = text
    .toLowerCase()
    .split('')
    .map((c) => SWAPS[c] ?? c)
    .join('')
    .replace(/(.)\1{2,}/g, '$1$1'); // fuuuuck → fuuck
  return plain.split(/[^a-z]+/).filter(Boolean);
}

export function isClean(text: string): boolean {
  const ws = words(text);
  const squashed = ws.join('');
  return !ws.some((w) => BLOCKED.includes(w) || BLOCKED.includes(w.replace(/(.)\1+/g, '$1'))) &&
    // "f u c k" spelled out with spaces
    !BLOCKED.some((b) => b.length >= 4 && ws.every((w) => w.length === 1) && squashed.includes(b));
}

/** Returns an error message, or null if the name is fine. */
export function checkName(text: string, what = 'Name'): string | null {
  const t = text.trim();
  if (!t) return `${what} can't be empty.`;
  if (t.length > 40) return `${what} is too long (40 characters max).`;
  if (!isClean(t)) return `Let's keep ${what.toLowerCase()}s friendly. Try another.`;
  return null;
}

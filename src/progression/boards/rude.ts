/** Whole tags, and tags with digits after them: inside longer words these are harmless */
const EXACT = [
  'ASS', 'ARSE', 'CUM', 'TIT', 'TITS', 'COCK', 'DICK', 'FAG', 'FAGS', 'HOE', 'KKK', 'SEX', 'SLUT', 'WANK', 'ANAL', 'ANUS', 'NAZI', 'RAPE', 'RAPIST', 'PUSSY', 'TWAT', 'JIZZ', 'BOOBS', 'PORN',
  'KUS', 'KOS', 'KUSS', 'KOSS', 'KUSOMAK', 'KOSOMAK', 'KSOMK', 'KSMK', 'KOSOMK', 'KUSUMAK', 'TIZ', 'TEEZ', 'TEZI', 'TIZI', 'TIZAK', 'TEZAK', 'AYR', 'EYR', 'ZIB', 'ZEB', 'ZOB', 'ZUB', 'ZEBI', 'ZIBI', 'ZEBBI', 'NEEK', 'NEIK', 'ANEEK', 'NEEKAK', 'KHARA', 'ARS', '3ARS', 'A7A', '5ARA',
  'كس', 'كسك', 'كسمك', 'كسامك', 'كساختك', 'كسختك', 'زب', 'زبي', 'زبك', 'زبر', 'اير', 'ايري', 'ايرك', 'عير', 'نيك', 'انيك', 'انيكك', 'نيكك', 'خرا', 'خرى', 'خره', 'عرص', 'احا', 'سكس', 'لوطي', 'خول', 'طيز', 'طيزك', 'بز', 'بزاز',
];
/** Anywhere in it */
const INSIDE = ['FUCK', 'FUK', 'SHIT', 'CUNT', 'BITCH', 'NIGG', 'FAGGOT', 'WHORE', 'PENIS', 'VAGINA', 'HITLER', 'PEDO', 'SHARMOT', 'SHARMUT', 'SHRMOT', 'SHRMUT', 'MANYAK', 'MANYOK', 'MNAYEK', 'MANAYEK', 'GAHBA', 'GA7BA', 'QAHBA', '8A7BA', 'شرموط', 'شراميط', 'قحب', 'منيوك', 'منيك', 'منايك', 'متناك', 'طيز', 'كسم'];
const LOOKALIKE: Record<string, string> = { 0: 'O', 1: 'I', 3: 'E', 4: 'A', 5: 'S', 7: 'T', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ى': 'ي', 'ة': 'ه' };
const plain = (s: string): string => s.replace(/./gu, (c) => LOOKALIKE[c] ?? c);
const exact = new Set(EXACT);

/** Whether a tag, already normalised, is nothing to put on a board that everyone sees. It stops the obvious, not everything */
export function isRude(tag: string): boolean {
  const bare = tag.replace(/[0-9\u0660-\u0669\u06f0-\u06f9]+$/u, '');
  return [tag, bare, plain(tag), plain(bare)].some((t) => exact.has(t) || INSIDE.some((w) => t.includes(w)));
}

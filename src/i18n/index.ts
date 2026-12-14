import { en, type TranslationDict } from './en.ts';
import { kn } from './kn.ts';
import { hi } from './hi.ts';

export type LanguageCode = 'en' | 'kn' | 'hi';

export const LANGUAGES: Array<{ code: LanguageCode; label: string; nativeLabel: string }> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
];

const dictionaries: Record<LanguageCode, TranslationDict> = { en, kn, hi };

export function getDict(lang: LanguageCode): TranslationDict {
  return dictionaries[lang] || en;
}

export function pickLocalized(
  lang: LanguageCode,
  enVal?: string | null,
  knVal?: string | null,
  hiVal?: string | null
): string {
  if (lang === 'kn' && knVal && knVal.trim().length > 0) return knVal;
  if (lang === 'hi' && hiVal && hiVal.trim().length > 0) return hiVal;
  return enVal || '';
}

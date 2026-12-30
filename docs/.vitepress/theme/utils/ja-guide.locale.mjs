import { createGuideTranslator } from './ja-guide.mjs';

// The shared dictionary is supplied by the language pack. A bilingual build
// can still render the original labels without installing that pack.
const dictionaries = import.meta.env?.MODE ? import.meta.glob('../../data/ja-dict.json', { eager: true, import: 'default' }) : {};
const dictionary = dictionaries['../../data/ja-dict.json'] ?? { terms: {}, moves: {}, pokemon: {} };
export const guideJa = createGuideTranslator(dictionary);
export const jaName = id => dictionary.pokemon[id] || '';
export const jaMove = name => dictionary.moves[name] || guideJa(name);
export const kana = s => s.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g,
  ch => String.fromCharCode(ch.charCodeAt(0) + 0x60));

const DARK_BG_TYPES = new Set(['fighting', 'poison', 'ghost', 'dragon', 'dark']);

/**
 * 返回与属性底色满足 WCAG AA (≥ 4.5:1) 对比度的前景色。
 * 18 属性中格斗/毒/幽灵/龙/恶使用白字（对比度 5.58~6.69:1），
 * 其余 13 个浅/亮色属性使用深灰字 #111827（对比度 5.8~12.6:1）。
 */
export function isDarkTypeBg(typeKey: string): boolean {
  return DARK_BG_TYPES.has(typeKey);
}

export function getTypeTextColor(typeKey: string): string {
  return isDarkTypeBg(typeKey) ? '#ffffff' : '#111827';
}

// Optional locally licensed fonts. Source checkouts build with system fallbacks.
const fonts = import.meta.glob('../fonts/*.woff2', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export const serifMed = fonts['../fonts/Gambetta-Medium.woff2'] || '';
export const serifSemi = fonts['../fonts/Gambetta-Semibold.woff2'] || '';
export const sansReg = fonts['../fonts/Switzer-Regular.woff2'] || '';
export const sansMed = fonts['../fonts/Switzer-Medium.woff2'] || '';
export const sansSemi = fonts['../fonts/Switzer-Semibold.woff2'] || '';

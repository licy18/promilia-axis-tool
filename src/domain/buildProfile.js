// Compile-time product scope; no data catalogs belong in the router entry.
export const IS_CN_PUBLIC_BETA = import.meta.env?.MODE === 'cn-boss-public-beta';
export const IS_CN_BOSS_RELEASE = import.meta.env?.MODE === 'cn-boss' || IS_CN_PUBLIC_BETA;

/**
 * Rows shown before "Show more" on a ranked list, and how many each "Show more" (or each later
 * page, /delhi/page/2) adds. Plain constants in a server-safe module: importing them from a
 * "use client" file into a server page would hand the page client references, not numbers.
 */
export const INITIAL_ROWS = 20;
export const MORE_ROWS = 30;

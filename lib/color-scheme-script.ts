/** localStorage key for the light/dark override; see lib/color-scheme.ts. */
export const SCHEME_KEY = "ifr:color-scheme";

/** Runs before first paint, right after the color-scheme meta, so a pinned scheme never flashes. */
export const SCHEME_SCRIPT = `try{var s=localStorage.getItem(${JSON.stringify(SCHEME_KEY)});if(s==="light"||s==="dark")document.querySelector('meta[name="color-scheme"]').content=s}catch(e){}`;

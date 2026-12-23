export const KEY = 'theme';
/** Set while someone is logged in on this browser. It says nothing about who. */
export const SEEN = 'logged-in';
/** Runs before the first paint, so a dark screen never flashes white. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${KEY}');if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

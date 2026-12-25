// Where to go right after signing in, when signing in was a step on the way to something
let at: string | null = null;
export const setNext = (path: string | null) => { at = path; };
export const takeNext = () => { const p = at; at = null; return p; };

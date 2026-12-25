// A lighter copy of an uploaded picture, of the width it is shown at (lib/mediaSizes.js)
export const light = (url, width) => (/^\/api\/media\/[0-9a-f]{24}$/.test(url || '') ? `${url}?w=${width}` : url);

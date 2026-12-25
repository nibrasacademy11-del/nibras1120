// "-- --- ---" typed into a box to fill it was shown to visitors under five programs (23 Dec 2026).
// A line of dashes is no text, and a row of them after a sentence is dropped.
const ONLY_DASHES = /^[\s\-–—_]+$/;
const DASHES_AFTER = /(?:\s+[-–—_]+){2,}\s*$/;

function cleanText(value) {
    if (typeof value !== 'string') return value;
    if (ONLY_DASHES.test(value)) return '';
    // "الالتحول": the article typed twice, on the digital transformation programs
    return value.replace(DASHES_AFTER, '').replace(/الالتحول/g, 'التحول').trimEnd();
}

// Lists lose the lines that hold nothing else
const cleanList = (value) => (Array.isArray(value) ? value.map(cleanText).filter((x) => x !== '' && x !== null && x !== undefined) : value);

module.exports = { cleanText, cleanList };

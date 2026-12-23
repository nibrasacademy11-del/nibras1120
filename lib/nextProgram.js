// The program that suits someone who finished one (24 Dec 2026): one step up in the same specialty,
// then one step up in the academy's general track. Never one they already took.
const LADDER = ['course', 'diploma', 'master', 'phd'];
const spec = (p) => String((p && (p.specialtyKey || p.specialty)) || '');

function nextProgram(done, programs, takenIds = []) {
    if (!done) return null;
    const step = LADDER.indexOf(done.type);
    if (step < 0 || step === LADDER.length - 1) return null;
    const taken = new Set(takenIds.map(String));
    const open = programs.filter((p) => p.status === 'available' && !taken.has(String(p._id)));
    for (let k = step + 1; k < LADDER.length; k++) {
        const same = open.find((p) => p.type === LADDER[k] && spec(p) && spec(p) === spec(done));
        if (same) return same;
    }
    return open.find((p) => p.type === LADDER[step + 1] && spec(p) === 'business') || null;
}

module.exports = { LADDER, nextProgram };

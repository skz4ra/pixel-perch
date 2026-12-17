'use strict';

const RESIDENTS = ['octo','cat','bird','frog','penguin','ghost','pig'];
const SHINY_VISITORS = ['octo-shiny','cat-shiny','frog-shiny','penguin-shiny'];
const RARE_VISITOR = 'star';
const VISIT_INTERVAL = 75_000;
// A holiday guest can drop by again a few hours after it last left, never on every reload.
const SEASONAL_CHANCE = .25;
const SEASONAL_REST = 3*3600_000;
// Ordinary arrivals are mentioned at most once in ten minutes; rare ones always are.
const NOTICE_GAP = 10*60_000;

// Each quiet check can bring one visitor. No streaks, points, or guarantee.
// About one in 300 checks is a star spirit and one in 28 is a shiny.
function rollVisitor(random, extraShiny = []) {
    const roll = random();
    if (roll < .0033) return RARE_VISITOR;
    if (roll < .0383) {
        const choices = [...SHINY_VISITORS,...extraShiny];
        return choices[Math.floor(random()*choices.length)] ?? null;
    }
    return null;
}

function seasonalReady(seen, season, now) {
    return !seen || seen.season !== season || now-seen.left >= SEASONAL_REST;
}

if (typeof module !== 'undefined' && module.exports) module.exports = {rollVisitor,seasonalReady,RESIDENTS,SEASONAL_REST};

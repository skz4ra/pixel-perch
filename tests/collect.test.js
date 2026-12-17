'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { rollVisitor, seasonalReady, SEASONAL_REST } = require('../web/collect.js');
const { HOLIDAY_THEMES, holidayForDate } = require('../web/themes.js');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

test('偶遇有安静、异色、星灵三种结果，不因累计未遇见而强制出现', () => {
    assert.equal(rollVisitor(()=>.003), 'star');
    assert.equal(rollVisitor(()=>.02), 'octo-shiny');
    for (let i=0; i<50; i++) assert.equal(rollVisitor(()=>.9), null);
});

test('挂机一小时约一只异色，星灵要几个小时才遇到一次', () => {
    let seed = 123457;
    const random = () => (seed = seed*16807 % 2147483647) / 2147483647;
    // One roll every 75 seconds: 48 an hour, 48000 over a thousand hours.
    let shiny = 0, star = 0;
    for (let i=0; i<48000; i++) {
        const kind = rollVisitor(random);
        if (kind === 'star') star++;
        else if (kind) shiny++;
    }
    assert.ok(shiny/1000 > 1.3 && shiny/1000 < 2, `${shiny/1000} shiny an hour`);
    assert.ok(star/1000 > .1 && star/1000 < .22, `${star/1000} stars an hour`);
});

test('节日来客离开后休息几小时，换季或首次来访不受影响', () => {
    const left = 1_000_000;
    assert.ok(seasonalReady(null,'christmas',left));
    assert.ok(!seasonalReady({season:'christmas',left},'christmas',left+SEASONAL_REST-1));
    assert.ok(seasonalReady({season:'christmas',left},'christmas',left+SEASONAL_REST));
    assert.ok(seasonalReady({season:'christmas',left},'halloween',left+1));
});

test('圣诞异色只在节日候选中', () => {
    const rolls = () => { const values = [.02,.99]; return () => values.shift(); };
    assert.equal(rollVisitor(rolls()), 'penguin-shiny');
    assert.equal(rollVisitor(rolls(),['santa-shiny']), 'santa-shiny');
});

test('每年切换节日布景，春节跟随农历，元宵后恢复日常', () => {
    for (const [year,month,day,theme] of [
        [2026,12,15,'christmas'],[2027,1,5,'christmas'],[2027,1,6,'none'],
        [2026,10,23,'none'],[2026,10,24,'halloween'],[2027,11,2,'halloween'],[2027,11,3,'none'],
        [2026,2,17,'spring'],[2026,3,3,'spring'],[2026,3,4,'none'],
        [2027,2,1,'spring'],[2027,2,6,'spring'],[2027,2,21,'none'],
        [2028,1,26,'spring'],[2028,2,10,'none'],[2031,1,23,'spring'],[2031,7,1,'none'],
        [2027,1,29,'none'],[2027,1,30,'spring'],[2027,2,20,'spring'],
        [2041,1,24,'none'],[2041,1,25,'spring'],[2041,2,15,'spring'],[2041,2,16,'none']
    ]) assert.equal(holidayForDate(new Date(year,month-1,day)),theme,`${year}-${month}-${day}`);
});

test('节日贴图、异色和星灵素材齐全', () => {
    const web = join(__dirname, '..', 'web');
    for (const theme of Object.values(HOLIDAY_THEMES)) {
        if (theme.asset) assert.ok(existsSync(join(web, theme.asset + '.png')), theme.asset);
    }
    for (const file of ['star','shiny-orange-octopus','shiny-bean','shiny-sprout','shiny-frog',
                        'shiny-penguin','shiny-ghost','shiny-santa']) {
        assert.ok(existsSync(join(web, file+'.png')),file);
    }
});

'use strict';

const HOLIDAY_THEMES = {
    none: { label:'山谷日常', asset:null, visitor:null, extraShiny:[] },
    christmas: { label:'圣诞雪谷', asset:'holiday-christmas', visitor:'santa', extraShiny:['santa-shiny'],
        sky:['#93c5e8','#c6e6f5','#ffecd9'], description:'雪松挂满彩灯，雪人守着池塘，礼物堆在小屋旁。' },
    spring: { label:'春节灯会', asset:'holiday-spring', visitor:'bird-shiny', extraShiny:[],
        sky:['#ffc4ad','#ffddab','#fff4ce'], description:'梅花开满山谷，屋檐下挂起红灯笼，池塘里漂着莲花灯。' },
    halloween: { label:'万圣南瓜夜', asset:'holiday-halloween', visitor:'ghost-shiny', extraShiny:[],
        sky:['#453974','#965395','#ec8a76'], description:'紫色暮霭笼罩山谷，蝙蝠飞过屋顶，南瓜灯照亮小路。' }
};

// Keep the upcoming dates explicit: the Chinese calendar in some ICU versions
// puts 2027's first day on Feb 7 instead of Feb 6.
const LUNAR_NEW_YEAR = {
    2026:[2,17], 2027:[2,6], 2028:[1,26], 2029:[2,13], 2030:[2,3],
    2031:[1,23], 2032:[2,11], 2033:[1,31], 2034:[2,19], 2035:[2,8],
    2036:[1,28], 2037:[2,15], 2038:[2,4], 2039:[1,24], 2040:[2,12]
};

function dayNumber(year, month, day) {
    return Math.floor(Date.UTC(year,month-1,day)/86400000);
}

let lunarYear, lunarDay;
function lunarNewYear(year) {
    const known = LUNAR_NEW_YEAR[year];
    if (known) return dayNumber(year,known[0],known[1]);
    if (lunarYear === year) return lunarDay;
    lunarYear = year;
    lunarDay = NaN;
    const format = new Intl.DateTimeFormat('zh-CN-u-ca-chinese-nu-latn', {
        timeZone:'Asia/Shanghai', month:'numeric', day:'numeric'
    });
    if (format.resolvedOptions().calendar !== 'chinese') return lunarDay;
    for (let day = dayNumber(year,1,21); day <= dayNumber(year,2,21); day++) {
        const parts = format.formatToParts(new Date(day*86400000));
        if (['month','day'].every(type=>parts.some(p=>p.type === type && p.value === '1'))) {
            lunarDay = day;
            break;
        }
    }
    return lunarDay;
}

function holidayForDate(date = new Date()) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return 'none';
    const year = date.getFullYear();
    const month = date.getMonth()+1;
    const day = date.getDate();
    if ((month === 12 && day >= 15) || (month === 1 && day <= 5)) return 'christmas';
    if ((month === 10 && day >= 24) || (month === 11 && day <= 2)) return 'halloween';
    if (month <= 3) {
        const current = dayNumber(year,month,day);
        const first = lunarNewYear(year);
        if (current >= first-7 && current <= first+14) return 'spring';
    }
    return 'none';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { HOLIDAY_THEMES, holidayForDate };

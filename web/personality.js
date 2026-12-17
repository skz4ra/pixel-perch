'use strict';

// roam: chance to set out when a pet finishes resting; the rest of the time it
// stays and does something small in place. play: chance that small thing is a hop.
const PERSONALITIES = Object.freeze({
    gentle:{label:'文静',speed:.58,dwell:1.8,talk:170,roam:.3,play:.04,favorite:'树荫边的萤火石',hobbies:['在树下听风','看池塘里的倒影'],
        phrases:['风好舒服呀……','我想再坐一会儿。','这里很安静呢。','叶子在唱歌。','慢慢来就好。','水面亮晶晶的。']},
    shy:{label:'胆小',speed:.8,dwell:1.1,talk:145,roam:.55,play:.1,favorite:'小屋门廊',hobbies:['躲在屋檐下听雨','从门边悄悄看大家'],
        phrases:['刚刚是不是有什么声音？','我在这里就好……','你先走，我马上来。','可、可以靠近一点吗……','我只看一眼。','门边最安心了。']},
    chatty:{label:'话唠',speed:1,dwell:.72,talk:36,roam:.75,play:.25,favorite:'花圃旁的小路',hobbies:['找朋友聊天','一路分享新发现'],
        phrases:['我跟你说哦！','你猜我刚刚看到了什么？','我们一起去那边吧！','今天的云像棉花糖！','花圃里新开了一朵！','等等，我还没说完～','你听说了吗？']},
    lively:{label:'活泼',speed:1.45,dwell:.58,talk:85,roam:.9,play:.6,favorite:'池塘边的跳石',hobbies:['沿着小路跑一圈','踩着石头蹦来蹦去'],
        phrases:['再跑一圈！','跟上我呀！','今天也要玩个痛快！','嘿咻！','看我跳得多高！','比赛谁先到池塘！']},
    sleepy:{label:'慵懒',speed:.48,dwell:2.2,talk:210,roam:.25,play:.03,favorite:'果树下的软草地',hobbies:['在软草上打盹','晒着太阳发呆'],
        phrases:['再睡五分钟……','这里刚好可以躺下。','呼……我没睡着。','太阳暖洋洋的……','走不动啦……','嗯……开饭了吗？']},
    curious:{label:'好奇',speed:1.12,dwell:.8,talk:95,roam:.85,play:.3,favorite:'池塘浅水和蘑菇石',hobbies:['研究池塘边的新东西','沿路寻找有趣的小石头'],
        phrases:['咦？那是什么？','这里以前来过吗？','我想过去看看！','这块石头好圆！','鱼刚才跳了一下！','那边有脚印……']},
    clingy:{label:'黏人',speed:1.08,dwell:.78,talk:70,roam:.7,play:.2,favorite:'伙伴们身边',hobbies:['跟着伙伴一起散步','挨着朋友坐一会儿'],
        phrases:['等等我嘛～','我们一起去吧！','坐在你旁边可以吗？','不要走太快呀。','有你在真好～','我们是好朋友吧？']}
});

// Lines that fit the moment. Each is checked against the context the map passes in.
const MOMENT_LINES = [
    [c=>c.weather === 'rain' || c.weather === 'storm',['雨好大，先躲一躲。','听，雨滴在敲屋檐。','踩水坑最好玩了！']],
    [c=>c.weather === 'snow',['下雪啦！','雪花落在鼻子上了。','我们来堆雪人吧？']],
    [c=>c.weather === 'fog',['雾里什么都看不清……','像走在云里一样。']],
    [c=>c.phase === 'night',['星星出来了……','萤火虫在那边！','晚安，山谷。']],
    [c=>c.phase === 'dawn',['早上好呀。','露水凉凉的。']],
    [c=>c.phase === 'dusk',['天边变成橘子色了。','窗户亮灯啦。']],
    [c=>c.holiday === 'christmas',['铃儿响叮当～','圣诞快乐！','树上的星星好亮。']],
    [c=>c.holiday === 'spring',['新年好呀！','灯笼红红的。','给你拜年啦！']],
    [c=>c.holiday === 'halloween',['不给糖就捣蛋！','南瓜灯在笑呢。','我才不怕黑……']],
    [c=>c.friend,['你也来散步呀？','我们一起玩吧！','好久不见～']]
];

function makePersonality(random = Math.random) {
    const keys = Object.keys(PERSONALITIES);
    const key = keys[Math.floor(random()*keys.length)];
    const profile = PERSONALITIES[key];
    const pick = values => values[Math.floor(random()*values.length)];
    return {personality:key,phrase:pick(profile.phrases),hobby:pick(profile.hobbies),favorite:profile.favorite};
}

function personalityOf(key) {
    return Object.hasOwn(PERSONALITIES,key) ? PERSONALITIES[key] : PERSONALITIES.curious;
}

function speechDelay(key, random = Math.random) {
    const base = personalityOf(key).talk;
    return base*(.65+random()*.7);
}

// The catchphrase comes up now and then; most lines follow the personality or the moment.
function speechLine(profile, context = {}, random = Math.random) {
    const pick = values => values[Math.floor(random()*values.length)];
    const roll = random();
    if (roll < .25 && profile.phrase) return profile.phrase;
    if (roll < .6) {
        const fitting = MOMENT_LINES.filter(([fits])=>fits(context));
        if (fitting.length) return pick(pick(fitting)[1]);
    }
    return pick(personalityOf(profile.personality).phrases);
}

if (typeof module !== 'undefined' && module.exports) module.exports = {makePersonality,personalityOf,speechDelay,speechLine,PERSONALITIES};

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Meadow, weatherKind, phaseAt} = require('../web/meadow.js');

function field(n = 3) {
    let seed = 42;
    const world = new Meadow(() => (seed = seed * 16807 % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) world.add(String(i));
    return world;
}

test('自由散步、休息、相遇打招呼后自行恢复，不进入池水、房屋和农田', () => {
    const world = field(12);
    const seen = new Set();
    let greetings = 0;
    const pet = world.pets.get('0');
    for (let i = 0; i < 3600; i++) {
        const before = pet.action;
        world.tick(0.1, 'sun');
        if (pet.action === 'hello' && before !== 'hello') greetings++;
        for (const p of world.pets.values()) {
            assert.ok(p.x >= 30 && p.x <= 445 && p.y >= 122 && p.y <= 300);
            assert.ok(!(p.x > 330 && p.y > 178 && p.y < 249), '穿过深水');
            assert.ok(!(p.x > 403 && p.y > 254), '非青蛙跑进浅水');
            assert.ok(!(p.x > 310 && p.y < 153), '踩进农田');
            assert.ok(!(p.x < 160 && p.y < 149), '穿进房子');
            seen.add(p.action);
        }
    }
    for (const state of ['walk', 'rest', 'hello', 'watch', 'idle']) assert.ok(seen.has(state), state);
    assert.ok(greetings > 0 && greetings < 35, String(greetings));
});

test('点名逐个到达池塘、田埂、屋檐和树荫，其余桌宠继续活动；可中途取消', () => {
    const world = field();
    const pet = world.pets.get('1');
    const other = world.pets.get('2');
    for (const dest of ['pond','farm','porch','tree']) {
        const from = [other.x, other.y, other.action, other.wait];
        world.direct('1', dest);
        for (let i = 0; i < 220 && pet.command; i++) world.tick(.05, 'rain');
        assert.equal(pet.place, dest);
        assert.ok(['rest','watch'].includes(pet.action));
        assert.notDeepEqual([other.x,other.y,other.action,other.wait], from, '移动或休息倒计时应继续');
        assert.equal(other.command, null);
    }
    world.direct('1', 'farm');
    world.tick(.1, 'sun');
    world.direct('1', null);
    assert.equal(pet.command, null);
    assert.equal(pet.route.length, 0);
});

test('满组 12 只共享、3 只内置与 1 只试跑，初始和避雨的落点不重叠', () => {
    const world = field(16);
    for (let i=0;i<1200;i++) {
        const reserved = new Set([...world.pets.values()].map(p => (p.route.at(-1) || [p.x,p.y]).join(',')));
        assert.equal(reserved.size, 16, `已分配落点，时刻 ${i}`);
        world.tick(.1, i<600 ? 'rain' : 'sun');
    }
});

test('草地兼容原版 21 只伙伴同时在谷里，初始落点不重叠', () => {
    const world = field(21);
    const reserved = new Set([...world.pets.values()].map(p => [p.x,p.y].join(',')));
    assert.equal(reserved.size, 21);
});

test('来客沿着地图下缘小路走入，已有伙伴和落点不被挤掉', () => {
    const world = field(18);
    world.add('star',true);
    const p = world.pets.get('star');
    assert.ok(p.y >= 252);
    assert.equal(p.action,'walk');
    const target = p.route.at(-1);
    assert.equal(new Set([...world.pets.values()].map(q=>(q.route.at(-1) || [q.x,q.y]).join(','))).size,19);
    until(world,()=>p.place==='lawn','rain');
    assert.deepEqual([p.x,p.y],target);
    assert.ok(p.y < 235);
    until(world,()=>['porch','tree'].includes(p.place),'rain');
});

test('途中离场的来客沿已走过的入口路线折返', () => {
    for (const [position, remaining, expected] of [
        [[180,318],5,[[180,360]]],
        [[153,224],1,[[160,245],[181,254],[180,294],[180,360]]]
    ]) {
        const world = field(0);
        world.add('guest',true,{kind:'cat',personality:'gentle'});
        const pet = world.pets.get('guest');
        pet.x = position[0]; pet.y = position[1];
        pet.route = Array.from({length:remaining},(_,i)=>[i, i]);
        pet.arriving = true;
        world.retire('guest');
        world.tick(.1,'sun');
        assert.deepEqual(pet.route,expected);
        assert.equal(pet.leaving,true);
    }
});

test('访客过期时走出地图；打开资料时暂停，留下后不再离场', () => {
    const world = field(0);
    world.add('guest',true,{kind:'cat',personality:'shy'});
    const p = world.pets.get('guest');
    until(world,()=>p.place === 'lawn');
    p.life = .1;
    for (let i=0;i<300;i++) assert.deepEqual(world.tick(.1,'sun','guest'),[]);
    assert.equal(p.leaving,false);
    until(world,()=>p.leaving);
    const heldPosition = [p.x,p.y];
    for (let i=0;i<300;i++) assert.deepEqual(world.tick(.1,'storm','guest'),[]);
    assert.deepEqual([p.x,p.y],heldPosition);
    world.update('guest',p.profile,true);
    for (let i=0;i<3000;i++) assert.deepEqual(world.tick(.1,'sun'),[]);
    assert.ok(world.pets.has('guest'));
    assert.equal(p.leaving,false);

    world.add('leaver',true,{kind:'frog',personality:'shy'});
    const leaver = world.pets.get('leaver');
    until(world,()=>leaver.place === 'lawn');
    leaver.life = 0;
    let departed = [];
    for (let i=0;i<1250 && !departed.length;i++) departed = world.tick(.1,i%2 ? 'rain' : 'sun');
    assert.deepEqual(departed,['leaver']);
    assert.ok(leaver.y > 350, `last foot position ${leaver.y} must clear the tallest sprite`);
    assert.notEqual(world.visitor,leaver);
});

test('不同性格改变说话节奏、速度和进屋；青蛙在水里停，其他伙伴在岸上', () => {
    const world = new Meadow(()=>.77);
    world.add('frog',false,{kind:'frog-shiny',personality:'gentle'});
    world.add('cat',false,{kind:'cat',personality:'chatty'});
    const [frog,cat] = world.pets.values();
    assert.ok(frog.speed < cat.speed);
    assert.ok(frog.speech > cat.speech);
    until(world,()=>frog.place === 'water','sun',2400);
    assert.ok(frog.x >= 415 && frog.y >= 253);
    assert.ok(frog.wait > 4);
    const dry = new Meadow(()=>.52);
    dry.add('cat',false,{kind:'cat',personality:'curious'});
    for (let i=0;i<2500;i++) {
        dry.tick(.1,'sun');
        assert.notEqual(dry.pets.get('cat').place,'water');
    }
    const shy = new Meadow(()=>.9);
    shy.add('shy',false,{kind:'cat',personality:'shy'});
    until(shy,()=>shy.pets.get('shy').action === 'inside');
});

test('屋檐满位时雨雪中的伙伴改去仍有空位的树荫', () => {
    const world = field(9);
    const pets = [...world.pets.values()];
    for (const [pet,spot] of pets.slice(0,8).map((pet,i)=>[pet,[[101,152],[36,169],[125,155],[53,154],[146,162],[92,171],[117,173],[66,175]][i]])) {
        Object.assign(pet,{x:spot[0],y:spot[1],place:'porch',action:'rest',route:[],wait:30});
    }
    const guest = pets[8];
    Object.assign(guest,{place:'lawn',action:'idle',route:[],wait:30});
    world.random = () => .01;
    world.tick(.1,'rain');
    assert.equal(guest.to,'tree');
    assert.ok(guest.route.length);
});

test('下雨会寻找屋檐或树荫，指令优先', () => {
    const world = field();
    world.direct('0','pond');
    let rest = false, watch = false;
    for (let i = 0; i < 400; i++) {
        world.tick(.1, 'rain');
        const [first,second] = world.pets.values();
        if (first.place === 'pond') watch = true;
        if (['porch','tree'].includes(second.place) && second.action === 'rest') rest = true;
    }
    assert.ok(watch && rest);
});

test('目的地已满给出明确结果，不把用户指令改为别的目的地', () => {
    const world = field(16);
    const accepted = [...world.pets.keys()].map(id=>world.direct(id, 'farm'));
    assert.equal(accepted.filter(Boolean).length, 5);
    assert.ok(accepted.includes(false));
    for (const p of world.pets.values()) if (p.command) assert.equal(p.to, 'farm');
});

test('城市实况映射与昼夜边界，未知天气不冒充晴天', () => {
    assert.deepEqual([0,1,3,45,51,63,75,85,95,99,999,null].map(weatherKind),
        ['sun','sun','cloud','fog','rain','rain','snow','snow','storm','storm',null,null]);
    assert.deepEqual([0,6,12,18,23].map(phaseAt), ['night','dawn','day','dusk','night']);
});

function until(world, condition, kind = 'sun', steps = 1200) {
    for (let i=0; i<steps; i++) {
        world.tick(.05,kind);
        if (condition()) return;
    }
    assert.fail(`未等到预期状态：${[...world.pets.values()].map(p=>p.action)}`);
}

test('自主到门口，两次开关门；屋中停留，出门后恢复散步，天气不打断过门', () => {
    const world = field();
    until(world,()=>world.visitor != null);
    const p = world.visitor;
    assert.equal(p.action,'walk');
    assert.equal(p.to,'cottage');
    assert.equal(world.door,0);
    assert.deepEqual(p.route.at(-1),[76.5,155]);
    until(world,()=>p.action==='opening','storm');
    assert.deepEqual([p.x,p.y],[76.5,155]);
    const actions = [], aperture = [];
    let rest = 0;
    for (let i=0; i<600 && world.visitor; i++) {
        assert.equal(world.visitor,p);
        if (actions.at(-1)!==p.action) actions.push(p.action);
        assert.ok(world.door>=0 && world.door<=1);
        if (world.door>0 && world.door<1) aperture.push(p.action);
        if (p.action==='inside') {
            assert.equal(world.door,0);
            assert.equal(world.pets.get(p.id),p);
            rest+=.05;
        }
        if (['entering','exiting'].includes(p.action)) assert.equal(world.door,1);
        world.tick(.05, i%2?'snow':'sun');
    }
    assert.deepEqual(actions,['opening','entering','closing','inside','reopening','exiting','shutting']);
    assert.deepEqual([...new Set(aperture)],['opening','closing','reopening','shutting']);
    assert.ok(rest>=7 && rest<20, String(rest));
    assert.equal(world.door,0);
    assert.equal(p.action,'walk');
    assert.notEqual(p.to,'cottage');
});

test('门口独占，进屋或屋内点名必须先走出门再去预订的地点', () => {
    for (const action of ['entering','inside','exiting']) {
        const world = field(16);
        until(world,()=>world.visitor?.action===action);
        const p = world.visitor;
        assert.ok(world.direct(p.id,'pond'));
        assert.equal(p.action,action);
        assert.equal(p.command,'pond');
        let exited = false;
        until(world,()=>{
            if (p.action==='exiting') exited = true;
            assert.ok([...world.pets.values()].filter(q=>q.to==='cottage' || q.place==='cottage').length<=1);
            return p.place==='pond';
        },'storm',300);
        assert.ok(exited);
        assert.equal(p.action,'watch');
    }
});

test('进屋前改道、屋中取消指令和撤回伙伴都不会把门卡住', () => {
    const world = field();
    until(world,()=>world.visitor != null);
    const first = world.visitor;
    assert.ok(world.direct(first.id,'tree'));
    assert.equal(world.visitor,null);
    until(world,()=>world.visitor?.action==='inside','sun',2400);
    const p = world.visitor;
    assert.ok(world.direct(p.id,'farm'));
    assert.ok(world.direct(p.id,null));
    assert.equal(p.action,'inside');
    assert.equal(p.command,null);
    until(world,()=>p.action==='exiting');
    world.remove(p.id);
    assert.ok(!world.pets.has(p.id));
    assert.equal(world.visitor,null);
    assert.equal(world.door,0);
    // A visit is a 22% roll per decision once the door cools down; allow a few minutes.
    until(world,()=>world.visitor?.action==='inside','rain',4800);
});

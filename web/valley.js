'use strict';

const valleyApp = (() => {
    const world = new Meadow();
    const items = new Map();
    const places = {tree:'树荫',porch:'屋檐'};
    const labels = {idle:'发呆',hello:'打招呼',rest:'打盹',opening:'开门',entering:'走进小屋',
        closing:'关门',inside:'在屋里休息',reopening:'准备出门',exiting:'走出小屋',shutting:'关好门'};
    const door = byId('door').getContext('2d');
    door.imageSmoothingEnabled = false;
    const terrain = byId('terrain');
    const life = byId('life');
    const lighting = byId('lighting');
    const holiday = byId('holiday-art');
    const root = byId('valley');
    let selected = null, engine;
    let frame, last = 0, elapsed = 0, litPhase;

    function describe(p) {
        if (p.action === 'walk' && p.to === 'cottage') return '走向小屋';
        if (p.leaving) return '沿着小路回家';
        if (p.arriving) return '沿着小路走来';
        if (p.action === 'walk') return '散步';
        if (p.place === 'pond') return '池边看鱼';
        if (p.place === 'farm') return '田边看麦子';
        if (p.action === 'rest' && places[p.place] && ['rain','storm','snow'].includes(climate.kind)) return `${places[p.place]}避${climate.kind === 'snow' ? '雪' : '雨'}`;
        if (p.place === 'water') return '在浅水里踩着石头';
        if (p.place === 'flowers') return '在花圃边闻花香';
        if (p.place === 'swing') return '在树下荡秋千';
        if (p.action === 'eat') return '吃点心';
        if (p.action === 'hop') return '蹦蹦跳跳';
        if (p.with && p.action === 'idle') return '挨着伙伴坐着';
        if (p.run) return '和伙伴追着跑';
        return labels[p.action] || '散步';
    }

    function text(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }

    // Most frames move only a few pets; untouched styles skip a style recalculation.
    function style(node, name, value) {
        if (node.style[name] !== value) node.style[name] = value;
    }

    // One update per display frame on a 60 Hz screen, every other frame at 120 Hz.
    // The margin keeps a 16.6 ms frame from being skipped as "too early".
    const FRAME_GAP = 13;

    // Align to the original 15px door. Compress both its planks and the lit pane
    // toward the left hinge. The opaque opening hides the closed door underneath.
    function drawDoor() {
        door.clearRect(69,111,15,31);
        if (!world.door) return;
        door.fillStyle = '#291f30';
        door.fillRect(69,111,15,31);
        door.fillStyle = '#503138';
        door.fillRect(69,137,15,5);
        door.fillStyle = '#af6740';
        door.fillRect(69,140,15,2);
        const width = Math.round(15 - 14*world.door);
        const scene = !holiday.hidden && holiday.naturalWidth ? holiday : terrain;
        if (scene.naturalWidth) door.drawImage(scene,69,111,15,27,69,111,width,27);
        door.drawImage(lighting,69,111,15,27,69,111,width,27);
        door.drawImage(life,69,111,15,27,69,111,width,27);
        door.fillStyle = '#643838';
        door.fillRect(68+width,111,1,29);
    }

    function draw() {
        drawDoor();
        const px = 480 / (root.clientWidth || 480);
        const profileState = byId('profile').open ? byId('profile-state') : null;
        for (const [id,p] of world.pets) {
            const item = items.get(id);
            if (!item) continue;
            const {actor,bubble} = item;
            const active = id === selected;
            const y = p.y-20*p.depth;
            const t = Math.min(1,p.depth/.73);
            const width = 5.1-2.4*t, minWidth = 23*(1-t);
            const opacity = Math.min(1,(1-p.depth)*4);
            style(actor,'left',`${p.x/4.8}%`);
            style(actor,'top',`${y/3.12}%`);
            actor.hidden = ['closing','inside','reopening'].includes(p.action);
            if (p.depth > 0) {
                actor.style.width = `max(${width}%,${minWidth}px)`;
                actor.style.opacity = String(opacity);
            } else if (actor.style.width) {
                actor.style.removeProperty('width');
                actor.style.removeProperty('opacity');
            }
            // The entrance queue extends past the 312px map. Keep the selected
            // sprite and its hit area above the queue, just below effects (400).
            const layer = active ? 399 : Math.round(p.y);
            style(actor,'zIndex',String(layer));
            // Meadow decides when to hop, snack or wave; the renderer only plays it.
            if (p.cue !== item.cue) {
                item.cue = p.cue;
                if (p.gesture) engine?.react(id,p.gesture);
            }
            engine?.paint(p,actor,y,Math.max(width*4.8,minWidth*px),opacity,layer,active,climate.cast);
            if (actor.dataset.state !== p.action) actor.dataset.state = p.action;
            if (actor.dataset.left !== String(p.left)) actor.dataset.left = String(p.left);
            const label = describe(p);
            const saying = p.speaking > 0 ? p.line || item.profile.phrase : p.action === 'rest' ? 'Z z' : '';
            text(bubble,saying || '');
            if (saying) {
                actor.classList.toggle('bubble-left',p.x < 80);
                actor.classList.toggle('bubble-right',p.x > 400);
            }
            item.status = label;
            if (active && profileState) text(profileState,label);
        }
    }

    function focus(id) {
        selected = id;
        if (id && items.has(id)) root.dispatchEvent(new CustomEvent('inspect',{detail:id}));
        for (const [key,item] of items) item.actor.setAttribute('aria-pressed',String(key === id));
        draw();
    }

    function remove(id) {
        const item = items.get(id);
        if (!item) return;
        engine?.remove(id);
        item.actor.remove();
        items.delete(id);
        world.remove(id);
        if (selected === id) focus(null);
        else drawDoor();
    }

    function add(id, name, image, arriving, profile) {
        const existing = items.get(id);
        if (existing) {
            existing.profile = profile;
            existing.actor.setAttribute('aria-label',`查看伙伴：${name}`);
            existing.actor.title = name;
            if (existing.actor.firstChild.src !== image) {
                engine?.remove(id);
                existing.actor.firstChild.src = image;
            }
            world.update(id,profile,profile.owned);
            draw();
            return;
        }
        const actor = document.createElement('button');
        const bubble = document.createElement('span');
        const sprite = new Image();
        sprite.alt = '';sprite.src = image;sprite.draggable = false;
        bubble.setAttribute('aria-hidden','true');
        if (profile.kind?.split('-')[0] === 'octo') actor.className = 'octo';
        actor.setAttribute('aria-label',`查看伙伴：${name}`);
        actor.title = name;
        actor.append(sprite,bubble);
        actor.onclick = () => focus(id);
        actor.setAttribute('aria-pressed','false');
        items.set(id,{actor,bubble,profile,status:'散步',cue:0});
        world.add(id,!profile.owned,profile,arriving);
        byId('actors').append(actor);
        draw();
    }

    function tick(now) {
        if (document.hidden) return;
        const dt = last ? Math.min(.1,(now-last)/1000) : 0;
        if (engine || !last || now-last >= FRAME_GAP) {
            last = now;
            elapsed += dt;
            const profileOpen = byId('profile').open || byId('studio').open;
            const held = profileOpen && home.isVisiting(selected) ? selected : null;
            const moment = {phase:root.dataset.phase,holiday:root.dataset.holiday};
            for (const id of world.tick(dt,climate.kind,held,moment)) home.leaveVisitor(id);
            climate.draw(elapsed);
            if (root.dataset.phase !== litPhase) {
                litPhase = root.dataset.phase;
                engine?.tint(getComputedStyle(root).getPropertyValue('--subject').trim() || 'none');
            }
            draw();
        }
        if (!engine) frame = requestAnimationFrame(tick);
    }

    function run() {
        cancelAnimationFrame(frame);
        const hidden = document.hidden;
        root.classList.toggle('paused',hidden);
        last = 0;
        if (!hidden) {
            climate.update();
            if (!engine) frame = requestAnimationFrame(tick);
        }
    }

    document.addEventListener('visibilitychange',run);
    setInterval(() => {
        if (!document.hidden) climate.update();
    },10000);
    root.onclick = event => { if (event.target === root) focus(null); };
    run();
    // Keep CSS and the original clock until Phaser's scene is ready, including
    // when the optional library is blocked or can't start on this device.
    if (window.Phaser && typeof startPetEngine === 'function') {
        startPetEngine(renderer => {
            cancelAnimationFrame(frame);
            engine = renderer;
            last = 0;
            litPhase = null;
        },tick);
    }
    return {add,remove,focus,retire:id=>world.retire(id),
        get selected(){return selected;},get(id){return items.get(id);},get world(){return world;}};
})();

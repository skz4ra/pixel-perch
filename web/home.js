'use strict';

const home = (() => {
    const app = valleyApp;
    const key = 'pixel-perch:home:1';
    const names = {
        octo:'克劳德',
        cat:'灰豆',
        bird:'麦芽',
        frog:'青团',
        penguin:'冰糖',
        ghost:'阿飘',
        santa:'圣诞克劳德',
        'ghost-shiny':'异色·阿飘',
        'santa-shiny':'异色·圣诞克劳德',
        'octo-shiny':'异色·克劳德',
        'cat-shiny':'异色·灰豆',
        'bird-shiny':'异色·麦芽',
        'frog-shiny':'异色·青团',
        'penguin-shiny':'异色·冰糖',
        star:'星灵',
        pig:'桃桃'
    };
    const legacyProfile = {
        octo:'lively',cat:'gentle',bird:'curious',frog:'gentle',penguin:'sleepy',ghost:'lively',pig:'sleepy',
        santa:'lively','ghost-shiny':'curious','santa-shiny':'curious','octo-shiny':'curious',
        'cat-shiny':'gentle','bird-shiny':'curious','frog-shiny':'gentle','penguin-shiny':'sleepy',star:'gentle'
    };
    // Shown on the profile card. Holiday guests come only in their own season.
    const rarity = {
        star:['star','超稀有 · 星灵','落在小路上的星星，很少来谷里。'],
        santa:['holiday','节日限定 · 圣诞','只在圣诞雪谷的日子里来访。'],
        'santa-shiny':['shiny','异色 · 圣诞限定','圣诞期间才会遇到的异色。'],
        'bird-shiny':['holiday','节日限定 · 春节','只在春节灯会时来拜年，也是一只异色。'],
        'ghost-shiny':['holiday','节日限定 · 万圣','只在万圣南瓜夜飘进山谷，也是一只异色。']
    };
    function rarityOf(kind) {
        if (rarity[kind]) return rarity[kind];
        if (kind?.endsWith('-shiny')) return ['shiny','异色','和平常的颜色不一样，难得一见。'];
        return null;
    }
    const pets = new Map(), visitors = new Map();
    const status = byId('save-state');
    let active, blocked = false, sequence = 0, notice = '';
    const full = () => pets.size >= 12;
    const validPixels = pixels => typeof pixels === 'string' && /^[0-9a-f]{4096}$/.test(pixels) && !/^(?:...0)+$/.test(pixels);

    function validName(name) {
        return typeof name === 'string' && name.trim().length > 0 && name.length <= 12 && !/[\p{C}\p{Zl}\p{Zp}]/u.test(name);
    }

    function picture(pixels) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const paint = canvas.getContext('2d');
        const image = paint.createImageData(32,32);
        for (let i=0; i<pixels.length; i++) image.data[i] = parseInt(pixels[i],16)*17;
        paint.putImageData(image,0,0);
        return canvas.toDataURL();
    }

    function sprite(kind) { return document.querySelector(`[data-kind="${kind}"]`); }

    function spritePixels(kind) {
        const source = sprite(kind);
        if (!source?.naturalWidth || !source.naturalHeight) return null;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const paint = canvas.getContext('2d',{willReadFrequently:true});
        const scale = 32/Math.max(source.naturalWidth,source.naturalHeight);
        const width = Math.max(1,Math.round(source.naturalWidth*scale));
        const height = Math.max(1,Math.round(source.naturalHeight*scale));
        paint.imageSmoothingEnabled = scale < 1;
        paint.drawImage(source,Math.floor((32-width)/2),32-height,width,height);
        const data = paint.getImageData(0,0,32,32).data;
        let pixels = '', visible = false;
        for (let i=0; i<data.length; i+=4) {
            if (data[i+3] < 16) pixels += '0000';
            else {
                visible = true;
                for (let c=0; c<4; c++) pixels += (data[i+c]>>4).toString(16);
            }
        }
        return visible ? pixels : null;
    }

    function imageFor(kind, pixels) {
        if (pixels && pixels !== 'octo') return picture(pixels);
        return sprite(kind)?.src || '';
    }

    function display(record, arriving = false) {
        app.add(record.id,record.name,imageFor(record.kind,record.pixels),arriving,record);
    }

    function uniqueId(prefix) {
        const stamp = Date.now();
        let id;
        do {
            sequence++;
            id = prefix === 'guest'
                ? `guest-${stamp.toString(36)}-${sequence.toString(36)}`
                : `made-${stamp}-${sequence}`;
        } while (pets.has(id) || visitors.has(id));
        return id;
    }

    function visitorId() { return uniqueId('guest'); }

    function defaultProfile(kind) {
        const key = legacyProfile[kind] || 'curious';
        const profile = personalityOf(key);
        return {personality:key,phrase:profile.phrases[0],hobby:profile.hobbies[0],favorite:profile.favorite};
    }

    function isRecordId(id) {
        return typeof id === 'string' && (Object.hasOwn(names,id) || /^made-\d+(?:-\d+)?$/.test(id) || /^guest-[a-z\d]+-[a-z\d]+$/.test(id));
    }

    // Keep a copy of the save as it was before any record was dropped.
    function backup(raw) {
        try {
            if (localStorage.getItem(key+':backup') !== raw) localStorage.setItem(key+':backup',raw);
            return true;
        } catch { return false; }
    }

    function record(raw, version) {
        if (!raw || !validName(raw.name) || !isRecordId(raw.id) || pets.has(raw.id) ||
            !Number.isInteger(raw.bond) || raw.bond < 1 || raw.bond > 5) return null;
        if (version === 2 && typeof raw.kind !== 'string') return null;
        const kind = raw.kind === undefined ? (Object.hasOwn(names,raw.id) ? raw.id : 'custom') : raw.kind;
        if (typeof kind !== 'string' || !(Object.hasOwn(names,kind) || kind === 'custom') ||
            (kind === 'octo' ? raw.pixels !== 'octo' : !validPixels(raw.pixels))) return null;
        if (version === 2 && (typeof raw.personality !== 'string' || !Object.hasOwn(PERSONALITIES,raw.personality))) return null;
        const traits = version === 2
            ? {personality:raw.personality,phrase:raw.phrase,hobby:raw.hobby,favorite:raw.favorite}
            : defaultProfile(kind);
        if (![traits.phrase,traits.hobby,traits.favorite].every(value=>typeof value === 'string' && value.trim().length > 0 && value.length <= 100)) return null;
        return {id:raw.id,kind,name:raw.id === 'octo' && raw.name === '小橘' ? '克劳德' : raw.name,
            pixels:raw.pixels,bond:raw.bond,...traits,owned:true};
    }

    function restore() {
        let raw;
        try {
            raw = localStorage.getItem(key);
            const data = JSON.parse(raw);
            if (data === null) return;
            if (![undefined,1,2].includes(data.version) || !Array.isArray(data.pets) || data.pets.length > 12) throw Error();
            let skipped = 0;
            for (const item of data.pets) {
                const pet = record(item,data.version);
                if (pet) pets.set(pet.id,pet);
                else skipped++;
            }
            // Nothing readable: leave the original untouched rather than replace it.
            if (data.pets.length && !pets.size) throw Error();
            // One damaged companion shouldn't empty the whole valley. Save a copy first.
            if (skipped && !backup(raw)) throw Error();
            active = pets.has(data.active) ? data.active : pets.keys().next().value;
            if (skipped) {
                notice = `有 ${skipped} 只伙伴的资料读不出来，已先跳过；原存档另存了一份。`;
                status.hidden = false;
                status.textContent = notice;
            }
        } catch {
            pets.clear(); blocked = true;
            status.hidden = false;
            status.textContent = '存档不可用，本次进度仅留在当前页面。';
        }
    }

    function save() {
        if (blocked) return;
        try {
            localStorage.setItem(key,JSON.stringify({version:2,active,pets:[...pets.values()].map(({owned,...pet})=>pet)}));
            status.hidden = !notice;
            status.textContent = notice;
        } catch {
            status.hidden = false;
            status.textContent = '本次进度未保存，刷新页面后可能丢失。';
        }
    }

    function encode(pixels) {
        if (pixels === 'octo') return pixels;
        let runs = '';
        for (let i=0; i<pixels.length;) {
            const color = pixels.slice(i,i+4);
            let count = 1;
            while (count < 255 && pixels.slice(i+count*4,i+count*4+4) === color) count++;
            runs += count.toString(16).padStart(2,'0') + color;
            i += count*4;
        }
        return runs;
    }

    function saveCompanion(pet) {
        saveFile(new Blob([JSON.stringify({version:1,name:pet.name,pixels:pet.pixels})],{type:'application/json'}),'pixel-perch.perch');
    }

    function transfer(pet) {
        const work = byId('work');
        work.onclick = null;
        if (!pet?.owned) {
            work.removeAttribute('href');
            work.hidden = true;
            byId('transfer-note').textContent = '';
            return;
        }
        const name = Array.from(new TextEncoder().encode(pet.name), b=>b.toString(16).padStart(2,'0')).join('');
        const query = `name=${name}&art=${encode(pet.pixels)}`;
        const longArt = query.length > 1900;
        if (longArt) work.onclick = () => saveCompanion(pet);
        work.hidden = false;
        work.href = longArt ? 'vscode://skz4ra.pixel-perch/import' : `vscode://skz4ra.pixel-perch/adopt?${query}`;
        byId('transfer-note').textContent = longArt
            ? '花纹较多，点「带去 VS Code」会下载伙伴文件并打开 VS Code 导入。'
            : '会打开 VS Code，把这只伙伴带到 Chat 输入框旁。';
    }


    function get(id) { return pets.get(id) || visitors.get(id) || null; }

    function inspect(id) {
        const companion = get(id);
        const profile = byId('profile');
        if (!companion || profile.open) return;
        if (companion.owned) {
            active = id;
            save();
        }
        const actor = app.get(id);
        byId('profile-name').textContent = companion.name;
        const badge = byId('profile-rarity'), rare = rarityOf(companion.kind);
        badge.hidden = !rare;
        if (rare) {
            badge.dataset.rarity = rare[0];
            badge.textContent = rare[1];
            badge.title = rare[2];
        }
        const visitorName = byId('visitor-name');
        visitorName.value = companion.name;
        byId('visitor-name-label').hidden = !!companion.owned;
        byId('work-help').hidden = !companion.owned;
        byId('profile-image').src = imageFor(companion.kind,companion.pixels);
        byId('profile-personality').textContent = personalityOf(companion.personality).label;
        byId('profile-hobby').textContent = companion.hobby;
        byId('profile-phrase').textContent = `「${companion.phrase}」`;
        byId('profile-favorite').textContent = companion.favorite;
        byId('profile-state').textContent = actor?.status || '在谷里散步';
        byId('keep-companion').hidden = !!companion.owned;
        byId('keep-companion').disabled = full() || !validName(visitorName.value.trim());
        byId('keep-note').hidden = companion.owned || !full();
        transfer(companion);
        profile.showModal();
    }

    byId('valley').addEventListener('inspect',event=>inspect(event.detail));
    byId('profile-close').onclick = () => byId('profile').close();
    byId('profile').addEventListener('click',event=>{ if (event.target === event.currentTarget) event.currentTarget.close(); });
    byId('profile').addEventListener('close',()=>{
        if (!byId('profile').open && !byId('studio').open) app.focus(null);
    });
    byId('visitor-name').oninput = event => {
        byId('keep-companion').disabled = full() || !validName(event.currentTarget.value.trim());
    };
    byId('keep-companion').onclick = () => {
        const id = app.selected;
        if (!canAdopt(id) || !validName(byId('visitor-name').value.trim())) return;
        if (adopt(id,byId('visitor-name').value.trim())) byId('profile').close();
    };
    const scenery = byId('scenery');
    byId('scene-name').onclick = () => scenery.showModal();
    byId('scenery-close').onclick = () => scenery.close();
    scenery.addEventListener('click',event=>{ if (event.target === scenery) scenery.close(); });

    function adopt(id, name, pixels) {
        const visitor = visitors.get(id);
        const kind = visitor?.kind || id;
        if (visitor && kind !== 'octo' && !pixels) pixels = spritePixels(kind);
        if (!canAdopt(id) || !validName(name) || (kind !== 'octo' && !validPixels(pixels))) return false;
        const record = visitor || {id:uniqueId('made'),kind:'custom',...makePersonality()};
        if (visitor) visitors.delete(id);
        Object.assign(record,{name,pixels:kind === 'octo' ? 'octo' : pixels,bond:record.bond || 1,owned:true});
        pets.set(record.id,record);
        active = record.id;
        display(record);
        save();
        mail.welcome(record);
        return true;
    }

    function showVisitor(kind, arriving = true) {
        if (!Object.hasOwn(names,kind) || [...visitors.values()].filter(p=>p.kind === kind).length >= 4 || visitors.size >= 5) return null;
        const profile = makePersonality();
        const record = {id:visitorId(),kind,name:names[kind],pixels:kind === 'octo' ? 'octo' : null,bond:1,...profile,owned:false};
        visitors.set(record.id,record);
        display(record,arriving);
        return record.id;
    }

    function leaveVisitor(id) {
        const record = visitors.get(id);
        if (!record) return false;
        visitors.delete(id);
        app.remove(id);
        return true;
    }

    function canAdopt(id) { return !full() && (id === 'custom' || visitors.has(id)); }

    restore();
    for (const pet of pets.values()) display(pet);
    const mail = createMailbox(pets,imageFor,blocked);
    return {sprite,validName,canAdopt,adopt,showVisitor,leaveVisitor,checkMail:mail.check,isVisiting:id=>visitors.has(id),get,
        get full(){return full();},get visitorCount(){return visitors.size;}};
})();

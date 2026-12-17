(() => {
    'use strict';
    const valley = byId('valley');
    const art = byId('holiday-art');
    const picker = byId('season');
    const terrain = byId('terrain');
    let theme, themeKey, seasonalGuests = new Set(), elapsed = 0, last = performance.now(), lastNotice = -Infinity;
    const seenKey = 'pixel-perch:seasonal-guest:1';

    // A manual choice is a backdrop preview. Only the calendar can change the guests.
    function scenery(dateKey) {
        const preview = picker.value !== 'auto';
        const key = preview ? picker.value : dateKey;
        const scene = HOLIDAY_THEMES[key];
        byId('scene-note').textContent = preview ? '正在预览地图，限定来客仍按真实节日到访。' : '节日随日期自动切换。';
        if (valley.dataset.holiday === key) return;
        valley.dataset.holiday = key;
        byId('scene-name').textContent = scene.label;
        terrain.hidden = false;
        art.hidden = true;
        if (scene.asset) {
            art.alt = scene.description;
            art.src = art.dataset[key];
        }
    }
    art.onload = () => {
        if (valley.dataset.holiday !== 'none') {
            terrain.hidden = true;
            art.hidden = false;
        }
    };
    art.onerror = () => {
        valley.dataset.holiday = 'none';
        byId('scene-name').textContent = HOLIDAY_THEMES.none.label;
        byId('scene-note').textContent = '节日地图加载失败，已切回日常地图。';
    };
    picker.onchange = () => scenery(holidayForDate());

    let lastDay;
    function season() {
        const now = new Date();
        const day = dayNumber(now.getFullYear(),now.getMonth()+1,now.getDate());
        if (day === lastDay) return;
        lastDay = day;
        const key = holidayForDate(now);
        home.checkMail(day,key);
        const next = HOLIDAY_THEMES[key];
        if (theme === next) return;
        scenery(key);
        for (const id of seasonalGuests) valleyApp.retire(id);
        seasonalGuests.clear();
        theme = next;
        themeKey = key;
    }

    // When the holiday guest last walked off, kept per season and across reloads.
    function seen() {
        try {
            const value = JSON.parse(localStorage.getItem(seenKey));
            return value && typeof value.season === 'string' && Number.isFinite(value.left) ? value : null;
        } catch { return null; }
    }
    function sawLeave() {
        try { localStorage.setItem(seenKey,JSON.stringify({season:themeKey,left:Date.now()})); } catch {}
    }

    // The first few feet of the entrance route can be outside the map.
    const approaching = new Set();
    function noticeArrivals() {
        for (const id of approaching) {
            const pet = valleyApp.world.pets.get(id);
            if (!pet || !home.isVisiting(id) || pet.leaving) {
                approaching.delete(id);
                continue;
            }
            if (pet.y > 304) continue;
            approaching.delete(id);
            const kind = pet.profile.kind;
            const special = seasonalGuests.has(id) || kind === 'star' || kind.endsWith('-shiny');
            if (!special && performance.now()-lastNotice < NOTICE_GAP) continue;
            if (!special) lastNotice = performance.now();
            valleyHints.guest(id,arrivalLine(kind,seasonalGuests.has(id)));
        }
    }

    const footsteps = {
        octo:'小路上多了一串软软的脚印……', cat:'草丛里沙沙响，好像有谁来了……', bird:'听见翅膀扑腾的声音……',
        frog:'呱——小路那头有动静。', penguin:'一摇一摆地，来了一位客人……', ghost:'一阵凉风轻轻飘了过来……',
        pig:'哼哼，好像有谁闻着花香来了……'
    };
    const holidayFootsteps = {christmas:'远处传来叮叮当当的铃铛声……', spring:'鞭炮声里，好像有位稀客……', halloween:'南瓜灯忽然闪了一下……'};
    function arrivalLine(kind, seasonal) {
        if (seasonal) return holidayFootsteps[themeKey] || '好像来了一位节日的客人……';
        if (kind === 'star') return '小路上好像落了一颗星星……';
        if (kind.endsWith('-shiny')) return '咦，那家伙的颜色有点特别……';
        return footsteps[kind] || '好像来了一个有意思的家伙……';
    }

    function seasonalGuest() {
        if (!theme.visitor || [...seasonalGuests].some(id=>home.get(id)?.kind === theme.visitor)) return null;
        if (!seasonalReady(seen(),themeKey,Date.now()) || Math.random() >= SEASONAL_CHANCE) return null;
        return theme.visitor;
    }

    function arrive() {
        if (home.visitorCount >= 5) return;
        const holiday = seasonalGuest();
        if (holiday) {
            const id = home.showVisitor(holiday);
            if (id) {
                approaching.add(id);
                seasonalGuests.add(id);
            }
            return;
        }
        const special = rollVisitor(Math.random,theme.extraShiny);
        const kind = special || RESIDENTS[Math.floor(Math.random()*RESIDENTS.length)];
        const id = home.showVisitor(kind);
        if (!id) return;
        approaching.add(id);
        if (theme.extraShiny.includes(kind)) seasonalGuests.add(id);
    }

    function tick() {
        if (document.hidden) return;
        season();
        for (const id of seasonalGuests) {
            if (home.isVisiting(id)) continue;
            // Kept or walked away, the next holiday guest waits a few hours.
            sawLeave();
            seasonalGuests.delete(id);
        }
        noticeArrivals();
        const now = performance.now();
        elapsed += now-last;
        last = now;
        if (elapsed < VISIT_INTERVAL) return;
        elapsed = 0;
        arrive();
    }

    // Let the player arrive to a lived-in map without being interrupted by notices.
    function seed() {
        const kinds = [...RESIDENTS];
        for (let i=0; i<3; i++) {
            const index = Math.floor(Math.random()*kinds.length);
            // Two are already on the lawn; the third walks in along the path.
            home.showVisitor(kinds.splice(index,1)[0], i === 2);
        }
    }

    document.addEventListener('visibilitychange',()=>{
        last = performance.now();
        if (!document.hidden) season();
    });
    season();
    seed();
    setInterval(tick,1000);
})();

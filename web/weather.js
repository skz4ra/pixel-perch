'use strict';

const climate = (() => {
    const valley = byId('valley');
    const select = byId('weather');
    const sky = byId('sky').getContext('2d');
    const air = byId('air').getContext('2d');
    const life = byId('life').getContext('2d');
    const light = byId('lighting').getContext('2d');
    const art = byId('holiday-art');
    const fallback = ['上海',31.23,121.47];
    let place, locating = false, locationRequest = 0;
    const names = {sun:'晴',cloud:'多云',fog:'雾',rain:'雨',storm:'雷雨',snow:'雪'};
    const cycle = ['sun','cloud','rain','cloud','sun','fog','sun','snow'];
    const palettes = {
        day:['#74c5e8','#a0e3ef','#fff1c5'], dawn:['#abbfdf','#f4c8b0','#fff1bc'],
        dusk:['#9b92c4','#f1a582','#ffde8b'], night:['#18223f','#243765','#4a6885']
    };
    // Sun position and ground shadow offset (in companion widths) share one direction.
    const sunlight = {
        dawn:{x:42, y:22, cast:.39, wash:['#ffbf9138','#ffc18c21','#8263a84b']},
        day:{x:264, y:15, cast:-.04},
        dusk:{x:354, y:24, cast:-.42, wash:['#ab45651d','#ed78393e','#47246285']},
        night:{x:307, y:17, cast:-.09, wash:['#111b461c','#111e52a9','#0c1545c1']}
    };
    let lightingKey, cast = 0;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let current, controller, nextCheck = 0, phase, kind, lastMinute = -1;

    function locate() {
        if (locating) return;
        locating = true;
        const request = ++locationRequest;
        const finish = where => {
            if (request !== locationRequest || !locating) return;
            locating = false;
            if (select.value !== 'local') return;
            place = where;
            controller?.abort();
            controller = null; current = null; nextCheck = 0;
            update(true);
        };
        if (!navigator.geolocation) { finish(fallback); return; }
        navigator.geolocation.getCurrentPosition(
            pos => finish(['本地', Number(pos.coords.latitude.toFixed(4)), Number(pos.coords.longitude.toFixed(4))]),
            () => finish(fallback),
            {timeout:4000, maximumAge:15*60000}
        );
    }

    async function query(city) {
        const [,lat,lon] = city;
        const request = new AbortController();
        controller = request;
        const timeout = setTimeout(() => request.abort(), 8000);
        try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,temperature_2m,is_day&timeformat=unixtime&forecast_days=1`;
            const response = await fetch(url, {credentials:'omit',referrerPolicy:'no-referrer',signal:request.signal,cache:'no-store'});
            if (!response.ok) throw Error();
            const {current:data} = await response.json();
            if (controller !== request) return;
            if (!weatherKind(data.weather_code) || !Number.isFinite(data.temperature_2m) || ![0,1].includes(data.is_day) ||
                !Number.isFinite(data.time) || Math.abs(data.time*1000-Date.now()) > 90*60000) throw Error();
            current = data;
        } catch {
            if (controller === request) current = null;
        } finally {
            clearTimeout(timeout);
            if (controller === request) {
                controller = null;
                nextCheck = Date.now()+15*60000;
                update(true);
            }
        }
    }

    function update(force = false) {
        const now = new Date();
        const minute = Math.floor(+now/60000);
        const mode = select.value;
        const live = mode === 'local';
        if (live) {
            if (!place) locate();
            else if (!controller && +now >= nextCheck) query(place);
        }
        if (!force && lastMinute === minute) return;
        lastMinute = minute;
        // The player's own clock; the live report only corrects day and night.
        const hour = now.getHours(), mins = now.getMinutes();
        const time = `${String(hour).padStart(2,'0')}:${String(mins).padStart(2,'0')}`;
        const clock = byId('clock');
        clock.dateTime = time;
        clock.textContent = time;
        phase = phaseAt(hour);
        if (current) {
            if (!current.is_day) phase = 'night';
            else if (phase === 'night') phase = 'day';
            kind = weatherKind(current.weather_code);
        } else kind = names[mode] ? mode : cycle[Math.floor(minute/5)%cycle.length];
        let label;
        if (current) label = `${place ? place[0] : '本地'} · ${Math.round(current.temperature_2m)}°C · ${names[kind]}`;
        else if (!live) label = `山谷模拟 · ${names[kind]}`;
        else if (!place) label = `定位中 · 模拟 ${names[kind]}`;
        else label = `${place[0]} · ${controller ? '实况查询中' : '实况不可用'} · 模拟 ${names[kind]}`;
        byId('sky-label').textContent = label;
        valley.dataset.phase = phase;
        valley.dataset.weather = kind;
        draw(0);
    }

    // This layer stays below the panes, moving door and pets. Repaint only when
    // the light or the visible terrain changes, not on each weather frame.
    function illuminate(holiday) {
        const key = `${phase}:${kind}:${holiday}`;
        if (key === lightingKey) return;
        lightingKey = key;
        const sun = sunlight[phase];
        const clear = kind === 'sun';
        const night = phase === 'night';
        cast = clear ? sun.cast : 0;
        valley.style.setProperty('--cast',`${cast*100}%`);
        valley.style.setProperty('--spread',1+Math.abs(cast)*1.5);
        light.clearRect(0,0,480,312);
        if (sun.wash) {
            const tint = light.createLinearGradient(0,0,0,312);
            tint.addColorStop(0,sun.wash[0]);
            tint.addColorStop(.3,sun.wash[1]);
            tint.addColorStop(1,sun.wash[2]);
            light.fillStyle = tint;
            light.fillRect(0,0,480,312);
        }
        function glow(x,y,rx,ry,color) {
            light.save();
            light.translate(x,y);
            light.scale(rx,ry);
            const halo = light.createRadialGradient(0,0,0,0,0,1);
            halo.addColorStop(0,color);
            halo.addColorStop(1,'transparent');
            light.fillStyle = halo;
            light.fillRect(-1,-1,2,2);
            light.restore();
        }
        if (clear && !night) {
            if (phase !== 'day') glow(sun.x,sun.y,285,230,'#ffda8566');
            // Step the canopy shadows in whole map pixels, anchored at each trunk.
            light.fillStyle = phase === 'day' ? '#173b5426' : '#32254e47';
            for (const [x,y,r] of [[222,125,37],[79,254,22],[252,281,20],[460,126,25]]) {
                for (let dy=0;dy<=10;dy++) {
                    const width = Math.round(r*Math.sqrt(1-((dy-5)/5)**2));
                    light.fillRect(x-width+Math.round(cast*(r+dy*3)),y+dy,2*width,1);
                }
            }
        }
        if (night && clear) glow(397,210,59,24,'#75caff42');
        if (!night && phase !== 'dusk') return;
        light.globalAlpha = night ? 1 : .62;
        glow(76,92,37,30,'#ff9d4a8c');
        glow(84,123,80,36,'#ff974979');
        glow(80,146,48,13,'#ffc36088');
        // Light pools align with the bulbs, lanterns and pumpkin posts in the artwork.
        if (holiday === 'christmas') {
            const colors = ['#ff7564','#ffdd69','#7fd6ff','#93ed9a','#ffb86b'];
            glow(265,72,18,18,'#ffbc36ac');
            light.fillStyle = '#fff2b4';
            light.fillRect(264,68,3,9);
            light.fillRect(261,71,9,3);
            for (const [x,y,c] of [[265,83,1],[260,90,0],[269,95,4],[256,99,2],[274,104,0],
                                    [263,107,1],[251,111,3],[269,113,2],[279,115,0]]) {
                glow(x,y+1,8,8,colors[c]+'ce');
                light.fillStyle = '#fff9da';
                light.fillRect(x,y,1,2);
            }
            for (let x=42,i=0;x<148;x+=9,i++) {
                const y = 106+Math.round(1.8*((x-92)/56)**2);
                glow(x,y,8,8,colors[i%5]+'ce');
                light.fillStyle = '#fff9da';
                light.fillRect(x,y,1,1);
            }
        } else if (holiday === 'spring') {
            for (const [x,y] of [[376,201],[404,220],[382,229],[443,214],[423,277],[467,258]]) {
                glow(x,y,14,11,'#ff9326a8');
                light.fillStyle = '#fff391';
                light.fillRect(x-1,y-3,3,3);
                light.fillRect(x-3,y+3,6,1);
            }
            for (const [x,y] of [[42,110],[101,114],[143,110],[192,65],[206,69],[221,71],[236,69],[250,64]]) {
                glow(x,y,17,19,'#ff6123bc');
                light.fillStyle = '#ffdc72';
                light.fillRect(x-2,y,5,1);
            }
        } else if (holiday === 'halloween') {
            for (const [x,y] of [[138,199],[177,225],[155,266],[207,286],[282,177],[334,141],[449,139],[52,147],[148,147],[320,240],[345,253]]) {
                glow(x,y+5,20,16,'#ff8a1f85');
                glow(x,y,7,6,'#ffb537cc');
            }
        }
        light.globalAlpha = 1;
    }

    function draw(t) {
        const night = phase === 'night';
        const clear = kind === 'sun';
        const rain = kind === 'rain' || kind === 'storm';
        const snow = kind === 'snow';
        const holiday = art.hidden ? 'none' : valley.dataset.holiday;
        const sun = sunlight[phase];
        const palette = phase !== 'day' ? palettes[phase] : clear ?
            HOLIDAY_THEMES[holiday]?.sky || palettes.day : ['#8babbf','#afc7cf','#dae2d1'];
        illuminate(holiday);
        if (reducedMotion.matches) t = 0;
        const rect = (ctx,x,y,w,h,color) => {
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(x),Math.round(y),w,h);
        };
        rect(sky,0,0,480,120,palette[0]);
        rect(sky,0,24,480,96,palette[1]);
        rect(sky,0,52,480,68,palette[2]);
        if (night && clear) {
            for (let i=0; i<53; i++) rect(sky,i*71%480,i*19%55,1,1, i%3 ? '#d6edff' : '#f0be81');
        }
        if (clear) {
            const col = night ? '#fff8d3' : phase === 'dusk' ? '#ffe78e' : '#fff3a2';
            for (let i=-11;i<=11;i++) {
                const w = Math.round(Math.sqrt(125-i*i));
                const cut = night && Math.abs(i+4)<=9 ? Math.round(Math.sqrt(88-(i+4)**2)) : 0;
                rect(sky,sun.x-w,sun.y+i,cut ? Math.max(0,Math.min(2*w,w+5-cut)) : 2*w,1,col);
            }
        }
        for (let i=0;i<(clear ? 5 : 13);i++) {
            const x = (i*127 + t*(2+i%3))%590 - 79;
            const y = 6+(i*19)%41;
            const color = night ? '#3f5575' : phase === 'dusk' ? '#ffce9b' : clear ? '#fffbe4' : '#dae3e0';
            rect(sky,x,y+6,43,4,color); rect(sky,x+6,y+3,30,5,color);
            rect(sky,x+10,y,13,5,color); rect(sky,x+19,y+5,20,3,color);
            rect(sky,x+4,y+10,36,2,night ? '#374767' : phase === 'dusk' ? '#dc8691' : clear ? '#d8eeee' : '#bccfd7');
        }
        air.clearRect(0,0,480,312); life.clearRect(0,0,480,312);
        if (night || phase === 'dusk' || rain) {
            for (const [x,y,w,h] of [[70,84,12,11],[113,112,15,13],[51,112,9,12],[72,114,9,8]]) {
                rect(life,x,y,w,h,night ? '#ffdb75' : '#ffb75c');rect(life,x+Math.floor(w/2),y,1,h,'#774335');rect(life,x,y+Math.floor(h/2),w,1,'#774335');
            }
        }
        for (let i=0;i<4;i++) {
            const up = (t*6+i*7)%28;
            rect(life,113+up*.43+Math.sin(t+i),49-up,4+Math.floor(up/4),3+Math.floor(up/6),`rgba(255,250,222,${.65-up/46})`);
        }
        for (let i=0;i<16;i++) {
            const x = 350+i*37%95 + Math.sin(t+i)*3;
            rect(life,x,193+i*13%34,3+Math.floor((1+Math.sin(t+i))*3),1,night ? '#81acce' : phase === 'dusk' ? '#ffcf8a' : '#e0f7ce');
        }
        if (clear && night) {
            for (let i=0;i<7;i++) {
                rect(life,393+Math.sin(t*2+i)*3-i%3,198+i*4,5+i%3*3,1,'#def7ffd1');
            }
        }
        const fish = Math.round(Math.sin(t*.55)*25);
        rect(life,391+fish,214,6,2,'#fca054');rect(life,391+fish+(Math.cos(t*.55)>0?-2:6),213,2,4,'#ee7945');
        if (night && !rain && !snow) {
            for (let i=0;i<19;i++) {
                const x = 30+i*113%405+4*Math.cos(i+t);
                const y = 130+i*71%95+4*Math.sin(i+t);
                rect(life,x,y,2,2,Math.sin(i+t)>.4 ? '#fff384' : '#ced88169');
            }
        }
        if (rain || snow) {
            if (kind === 'storm') rect(air,0,0,480,312,'#12254042');
            if (snow) {
                rect(life,0,0,480,312,night ? '#7594c42b' : '#ecf7fa36');
                for (let i=0;i<530;i++) rect(life,i*71%480,106+(i*31)%206,2+i%4,1,night ? '#b3d3f27d' : '#fffef6a8');
            }
            for (let i=0;i<(kind === 'storm' ? 370 : 214);i++) {
                const y = (i*31+t*(snow ? 12+i%10 : 86+i%41))%320-4;
                const x = (i*73+480+(snow ? Math.sin(i+t)*6 : -y*.23))%480;
                if (snow) rect(air,x,y,i%2+1,i%2+1,'#fff');
                else {
                    rect(air,x,y,1,3,'#e1faffac');rect(air,x-1,y+3,1,2,'#e1faff7c');
                    if (y > 197 && x > 343 && y < 226 && i%2) rect(air,x-2,y+5,5,1,'#f7fff4');
                }
            }
        }
        if (kind === 'fog') {
            rect(life,0,0,480,312,night ? '#839cc338' : '#ebf3f44d');
            for (let i=0;i<14;i++) rect(life,(i*79+t*4)%720-240,50+i*21%123,240,10,night ? '#98b5dd36' : '#e1f4f445');
        }
        if (clear && (holiday === 'christmas' || holiday === 'spring')) {
            const petals = holiday === 'spring';
            for (let i=0;i<(petals ? 25 : 38);i++) {
                const y = (i*53+t*(6+i%5))%312;
                const x = (i*97+t*3+Math.sin(i+t*.8)*9+480)%480;
                rect(air,x,y,petals ? 2 : 1,1,petals ? '#ffb2cdd0' : '#fffaf1bc');
            }
        }
    }
    const choiceKey = 'pixel-perch:weather:1';
    select.onchange = () => {
        try { localStorage.setItem(choiceKey,select.value); } catch {}
        ++locationRequest;
        locating = false;
        controller?.abort();
        controller = null; current = null; nextCheck = 0;
        update(true);
    };
    // Follow the local weather unless the player picked one. Without a location
    // this uses Shanghai, and without a report the valley's own cycle.
    let choice = 'local';
    try {
        const saved = localStorage.getItem(choiceKey);
        if ([...select.options].some(o=>o.value === saved)) choice = saved;
    } catch {}
    select.value = choice;
    update();
    return {update,draw,get cast() { return cast; },get kind() { return kind; }};
})();

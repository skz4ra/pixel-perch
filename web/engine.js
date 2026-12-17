'use strict';

// Meadow owns position and intent. Phaser only poses the artwork; it never
// changes a route, rolls for guests or writes to a player's drawing.
function startPetEngine(ready, tick) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pets = new Map();
    const durations = {jump:560, wave:960, eat:1120};
    let scene, ground, effects, time = 0, shade = 'none';
    // Dawn, dusk and night tint the pets. Baking the tint into each texture costs
    // one redraw per change instead of filtering the whole canvas every frame.
    const probe = document.createElement('canvas').getContext('2d');
    probe.filter = 'brightness(.5)';
    const bakes = probe.filter === 'brightness(.5)';
    if (bakes) document.getElementById('pet-engine').classList.add('baked');

    // Bake a short strip from the actual image, including saved 32px art.
    // Frames: neutral, eyes shut, left step, right step, raised paw.
    function makeSprite(id, image, appearance) {
        const kind = appearance?.split('-')[0] ?? 'made';
        const key = 'pet-'+id;
        const strip = scene.textures.createCanvas(key,160,32);
        const ctx = strip.context;
        ctx.imageSmoothingEnabled = false;
        const scale = 32/Math.max(image.naturalWidth,image.naturalHeight);
        const w = Math.round(image.naturalWidth*scale), h = Math.round(image.naturalHeight*scale);
        if (bakes) ctx.filter = shade;
        ctx.drawImage(image,Math.floor((32-w)/2),32-h,w,h);
        // The other frames copy the tinted first frame, so they must not tint again.
        ctx.filter = 'none';
        for (let i=0; i<5; i++) {
            strip.add(i,0,i*32,0,32,32);
            if (i) ctx.drawImage(strip.canvas,0,0,32,32,i*32,0,32,32);
        }
        // Only edit faces and limbs we know. A hand-drawn pet keeps every pixel.
        const eyes = {octo:[8,14,2,5],santa:[8,13,2,6],cat:[8,14,2,4],
            bird:[10,15,2,4],ghost:[8,10,2,4],star:[10,14,2,4],pig:[6,12,2,4,18]};
        if (eyes[kind]) {
            const [x,y,width,height,second = 32-x-width] = eyes[kind];
            for (const eye of [x,second]) {
                ctx.drawImage(strip.canvas,eye-1,y,1,height-1,32+eye,y,width,height-1);
            }
        }
        if (!['made','custom','ghost','star'].includes(kind)) {
            for (const [frame,side] of [[2,0],[3,16]]) {
                const x = frame*32+side;
                ctx.clearRect(x,27,16,5);
                ctx.drawImage(strip.canvas,side,27,16,5,x,27,16,3);
            }
        }
        if (kind === 'octo' || kind === 'santa') {
            const y = kind === 'octo' ? 18 : 19;
            ctx.clearRect(156,y,4,5);
            ctx.drawImage(strip.canvas,28,y+1,4,3,156,y-4,4,6);
        }
        const sprite = scene.add.sprite(0,0,key,0).setOrigin(.5,1);
        function motion(name, frames, frameRate) {
            sprite.anims.create({key:name,frames:frames.map(frame=>({key,frame})),frameRate,repeat:-1});
        }
        motion('walk',[0,2,2,0,3,3],9);
        motion('run',[0,2,2,0,3,3],14);
        motion('wave',[0,4,4,1],8);
        motion('eat',[0,0,1],8);
        const pet = {sprite,kind,offset:pets.size*419};
        pets.set(id,pet);
        return pet;
    }

    function remove(id) {
        const pet = pets.get(id);
        if (!pet) return;
        pet.sprite.destroy(); // also drops the sprite-local animations
        scene.textures.remove('pet-'+id);
        pets.delete(id);
    }

    function tint(filter) {
        if (!bakes || filter === shade) return;
        shade = filter;
        // Each pet rebuilds its strip on its next paint.
        for (const id of [...pets.keys()]) remove(id);
    }

    function react(id, action) {
        const pet = pets.get(id);
        if (!pet?.sprite.visible || reduced.matches) return false;
        pet.action = action;
        pet.start = time;
        return true;
    }

    // Draw tiny pixel particles in a shared layer. One bounded burst per pet;
    // repeated clicks replace a burst instead of leaving timers or emitters.
    function burst(action, t, x, y, size, side) {
        const unit = Math.max(2,Math.round(size/22));
        if (action === 'wave') {
            for (let i=0; i<3; i++) {
                const age = (t-i*.16)*1.5;
                if (age < 0 || age > 1) continue;
                const dx = Math.round(x+(i===1 ? -1 : 1)*side*size*(.43+.23*age));
                const dy = Math.round(y-size*(.7+.77*age));
                effects.fillStyle(0xf65b82,Math.min(1,(1-age)*4));
                effects.fillRect(dx+unit,dy,unit,unit).fillRect(dx+3*unit,dy,unit,unit);
                for (let j=0; j<3; j++) effects.fillRect(dx+j*unit,dy+(j+1)*unit,(5-j*2)*unit,unit);
            }
        } else if (action === 'eat') {
            const bite = Math.min(1,t*3);
            const dx = Math.round(x+side*size*(.64-.44*bite));
            const dy = Math.round(y-size*(.15+.24*bite+.06*Math.sin(6*Math.PI*t)));
            const r = unit*(t<.48 ? 4 : t<.75 ? 3 : 1);
            effects.fillStyle(0x88462e).fillCircle(dx,dy,r+unit);
            effects.fillStyle(0xffbd54).fillCircle(dx,dy,r);
            effects.fillStyle(0x994727).fillRect(dx,dy-unit,unit,unit).fillRect(dx-r/2,dy+unit,unit,unit);
            if (t>.35) {
                const age = (t*3)%1;
                effects.fillStyle(0xffbd54,1-age);
                for (const sign of [-1,1]) effects.fillRect(dx+sign*age*size*.29,dy+age*size*.42,unit,unit);
            }
        } else if (t>.72) {
            const age = (t-.72)/.28;
            effects.fillStyle(0xffefb0,1-age);
            for (const sign of [-1,1]) effects.fillRect(x+sign*(.32+.36*age)*size,y-6*age,unit*2,unit);
        }
    }

    function paint(p, actor, foot, width, opacity, layer, active, cast) {
        const image = actor.firstChild;
        if (!image.complete || !image.naturalWidth) return;
        const pet = pets.get(p.id) || makeSprite(p.id,image,p.profile.kind);
        const {sprite,kind} = pet;
        actor.classList.add('painted');
        sprite.setVisible(!actor.hidden);
        if (actor.hidden || reduced.matches || time-pet.start >= durations[pet.action]) pet.action = null;
        if (actor.hidden) return;

        const x = Math.round(2*p.x), y = Math.round(2*foot), size = Math.round(2*width);
        const moving = ['walk','entering','exiting'].includes(p.action);
        const state = pet.action || (moving ? (p.command || p.run ? 'run' : 'walk') :
            p.action === 'rest' ? 'sleep' : p.action === 'hello' ? 'wave' : 'idle');
        const phase = time+pet.offset;
        const t = pet.action ? (time-pet.start)/durations[pet.action] : 0;
        let lift = 0, stretch = 1, angle = 0;
        if (reduced.matches) {
            sprite.stop().setFrame(0);
        } else {
            if (sprite.anims.exists(state)) sprite.play(state,true);
            else {
                const blink = state === 'sleep' || (state === 'idle' && phase%4100<130);
                sprite.stop().setFrame(blink ? 1 : 0);
            }
            if (state === 'jump') {
                // Crouch, spring, land and settle, keeping the shadow grounded.
                const air = Phaser.Math.Clamp((t-.12)/.62,0,1);
                lift = .44*4*air*(1-air);
                stretch = t<.12 ? 1-.17*Math.sin(Math.PI*t/.12) : t<.74 ?
                    1+.12*Math.sin(2*Math.PI*air) : 1-.18*Math.sin(Math.PI*(t-.74)/.26);
            } else if (moving && !pet.action) {
                const stride = (sprite.anims.currentFrame.index-1)*Math.PI/3;
                lift = Math.abs(Math.sin(stride))*(kind==='frog' ? .25 : kind==='bird' ? .16 : p.command || p.run ? .13 : .075);
                angle = Math.sin(stride)*(kind==='penguin' ? 12 : 4);
                stretch = 1+lift*.36;
            } else if (state === 'wave') {
                const sway = Math.sin((pet.action ? t*4*Math.PI : phase/86));
                angle = sway*10;
                lift = .12*Math.abs(sway);
            } else if (state === 'eat') {
                stretch = 1-.15*Math.abs(Math.sin(3*Math.PI*t));
                angle = (p.left ? -1 : 1)*(1-stretch)*45;
            } else {
                stretch = (state==='sleep' ? .78 : 1)+.045*Math.sin(phase/370);
            }
            if (p.place === 'swing') {
                const sway = Math.sin(phase/440);
                angle = sway*8; lift = .04 + .09*Math.abs(sway);
            }
            if ((kind==='ghost' || kind==='star') && !pet.action && state!=='sleep') {
                lift = .15+.08*Math.sin(phase/330);
            }
        }
        const shadow = size*(.87-lift*.45);
        if (!p.depth && p.place === 'water') {
            const ripple = reduced.matches ? 0 : Math.sin(phase/280)*5;
            ground.lineStyle(2,0xbaf3d9,.55).strokeEllipse(x,y,shadow+8+ripple,size*.17);
        } else if (!p.depth) {
            if (active) {
                ground.fillStyle(0x714728).fillEllipse(x,y,shadow+10,size*.16+9);
                ground.fillStyle(0xffef98).fillEllipse(x,y,shadow+6,size*.16+5);
            }
            const length = 1+Math.abs(cast)*1.5;
            ground.fillStyle(0x18233e,.32).fillEllipse(x+Math.round(size*cast),y,shadow*length,size*.15);
        }
        sprite.setPosition(x,Math.round(y-lift*size)).setFlipX(p.left).setAngle(angle)
            .setDisplaySize(size*(2-stretch),size*stretch).setDepth(layer).setAlpha(opacity);
        const raised = `${Math.round(100*lift)}%`;
        if (actor.style.getPropertyValue('--lift') !== raised) actor.style.setProperty('--lift',raised);
        if (pet.action) burst(pet.action,t,x,y,size,p.left ? -1 : 1);
    }

    try {
        new Phaser.Game({
            type:Phaser.CANVAS, parent:'pet-engine', width:960, height:624,
            transparent:true, pixelArt:true, banner:false, autoFocus:false,
            audio:{noAudio:true}, input:{keyboard:false,mouse:false,touch:false,windowEvents:false},
            // A 13 ms minimum gap: every frame at 60 Hz, every other frame at 120 Hz.
            // An exact 60 limit would drop frames that arrive at 16.6 ms.
            fps:{limit:1000/13,smoothStep:false},
            scene:{
                create() {
                    scene = this;
                    ground = this.add.graphics().setDepth(-1);
                    effects = this.add.graphics().setDepth(400);
                    ready({paint,remove,react,tint});
                },
                update(now, delta) {
                    if (document.hidden) return;
                    time += Math.min(100,delta);
                    ground.clear(); effects.clear();
                    tick(now);
                }
            }
        });
    } catch (error) {
        console.warn('伙伴画布无法启动，继续使用原有动画。',error);
    }
}

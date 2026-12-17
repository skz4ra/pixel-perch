'use strict';

const traits = typeof module !== 'undefined' && module.exports
    ? require('./personality.js') : {personalityOf,speechDelay,speechLine};

function weatherKind(code) {
    if (code === 0 || code === 1) return 'sun';
    if ([2,3].includes(code)) return 'cloud';
    if ([45,48].includes(code)) return 'fog';
    if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return 'rain';
    if ([71,73,75,77,85,86].includes(code)) return 'snow';
    if ([95,96,99].includes(code)) return 'storm';
    return null;
}

function phaseAt(hour) {
    return hour < 5 || hour >= 20 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
}

// Positions are feet, in the same 480 × 312 coordinate system as the artwork.
const stops = {
    cottage: [[76.5,155]],
    porch: [[101,152],[36,169],[125,155],[53,154],[146,162],[92,171],[117,173],[66,175]],
    tree: [[212,131],[243,130],[188,139],[264,141],[228,148],[169,148],[201,152],[249,154],[217,158]],
    farm: [[367,156],[342,157],[393,157],[316,157],[418,159]],
    pond: [[304,202],[298,222],[306,181],[330,172],[357,172],[388,172],[416,172]],
    water: [[430,258],[453,267],[458,286],[430,288],[466,298]],
    flowers: [[236,268],[258,282],[286,272],[307,290],[326,277]],
    swing: [[105,266]],
    lawn: [[73,202],[105,181],[169,178],[195,213],[234,188],[269,220],[148,226],[270,165],[204,167],[129,200],[229,229],[51,181],[77,224],[246,208],[182,194],[147,187],[259,182],[209,188],[64,217],[282,203],[115,215],[162,197],[220,205],[255,225],[80,275],[344,273],[355,289]]
};

// Keep the first visitors away from the foreground that may be below the fold.
const upperLawn = stops.lawn.filter(([,y]) => y < 240);

// The doorstep stays in the walkable area. Only the crossing animation moves up the steps.
const visit = ['opening','entering','closing','inside','reopening','exiting','shutting'];
const swing = .5, crossing = 1.1;
const pathToGate = [[153,224],[160,245],[181,254],[180,294]];
const belowPond = [[294,261],[385,263],[405,264]];
const isFrog = p => p.profile.kind?.split('-')[0] === 'frog';
// Visitors stay 5–10 minutes; clingy ones linger and lively ones move on sooner.
const stayFor = {clingy:1.4, gentle:1.15, sleepy:1.2, lively:.8};
const snacks = ['farm','tree','flowers'];

class Meadow {
    constructor(random = Math.random) {
        this.random = random;
        this.pets = new Map();
        this.wet = false;
        this.visitor = null;
        this.door = 0;
        this.nextVisit = 3 + this.random()*4;
    }

    add(id, visitor = false, profile = {}, arriving = visitor) {
        if (this.pets.has(id)) return;
        const target = this.spot(visitor && !arriving ? upperLawn : stops.lawn);
        const [x,y] = target;
        const temperament = traits.personalityOf(profile.personality);
        const pet = {id,x,y,depth:0,action:'idle',place:'lawn',route:[],command:null,profile,
            visitor,owned:!visitor,leaving:false,cue:0,gesture:null,hops:0,run:false,with:null,line:'',
            life:visitor ? (300 + this.random()*300)*(stayFor[profile.personality] ?? 1) : Infinity,
            wait:.2 + this.random() * 2, cooldown:0, left:false,
            speed:(19 + this.random() * 10)*temperament.speed,
            speech:traits.speechDelay(profile.personality,this.random),speaking:0};
        if (arriving) {
            // Follow the footpath that continues into the newly revealed foreground.
            const queued = [...this.pets.values()].filter(p=>p.arriving && p.y > 294).length;
            Object.assign(pet,{x:180,y:318+queued*15,action:'walk',place:null,to:'lawn',arriving:true,
                route:[...pathToGate.slice().reverse(),target]});
        }
        this.pets.set(id,pet);
    }

    update(id, profile, owned) {
        const pet = this.pets.get(id);
        if (!pet) return;
        pet.profile = profile;
        pet.owned = owned;
        pet.visitor = !owned;
        pet.life = owned ? Infinity : pet.life;
        if (owned && pet.leaving) {
            pet.leaving = false;
            this.travel(pet,'lawn');
        }
    }

    depart(p) {
        if (p.leaving || !p.visitor) return;
        if (p === this.visitor) this.releaseDoor();
        let route;
        if (p.arriving) {
            const passed = Math.max(0,pathToGate.length+1-p.route.length);
            route = pathToGate.slice(pathToGate.length-passed);
        }
        else if (p.y >= 253) route = [...this.leaveWater(p),[181,254],[180,294]];
        else route = [...this.waypoints(p,pathToGate[0]),...pathToGate];
        p.leaving = true;
        p.arriving = false;
        p.speaking = 0;
        p.command = null;
        p.run = false;
        p.with = null;
        p.to = 'exit';
        p.action = 'walk';
        p.place = null;
        p.route = [...route,[180,360]];
    }

    retire(id) {
        const p = this.pets.get(id);
        if (p?.visitor) p.life = 0;
    }

    remove(id) {
        if (this.pets.get(id) === this.visitor) this.releaseDoor();
        this.pets.delete(id);
    }

    releaseDoor() {
        this.visitor = null;
        this.door = 0;
        this.nextVisit = 16 + this.random()*22;
    }

    advanceVisit(p, dt) {
        p.wait -= dt;
        if (p.action === 'inside' && p.command) p.wait = 0;
        if (p.wait <= 0) {
            const next = visit[visit.indexOf(p.action)+1];
            if (!next) {
                this.releaseDoor();
                p.depth = 0;
                p.place = null;
                p.action = 'walk';
                p.cooldown = 3;
                if (!p.command) this.choose(p);
                return;
            }
            p.action = next;
            p.wait = next === 'inside' ? 8 + this.random()*8 :
                next === 'entering' || next === 'exiting' ? crossing : swing;
        }
        switch (p.action) {
            case 'opening': case 'reopening': this.door = 1 - p.wait/swing; break;
            case 'entering': this.door = 1; p.depth = 1 - p.wait/crossing; break;
            case 'closing': this.door = p.wait/swing; p.depth = 1; break;
            case 'inside': this.door = 0; break;
            case 'exiting': this.door = 1; p.depth = p.wait/crossing; break;
            case 'shutting': this.door = p.wait/swing; p.depth = 0; break;
        }
    }

    spot(options, self) {
        const distances = options.map(([x,y]) => {
            let nearest = 36;
            for (const p of this.pets.values()) {
                if (p === self || (p.depth === 1 && !p.route.length)) continue;
                const [px,py] = p.route.at(-1) || [p.x,p.y];
                nearest = Math.min(nearest, Math.hypot(x-px, (y-py)*1.5));
            }
            return nearest;
        });
        const best = Math.max(...distances);
        if (best < 1) return null;
        const free = options.filter((_,i) => distances[i] >= Math.min(22,best));
        return free[Math.floor(this.random()*free.length)];
    }

    leaveWater(p) {
        return p.x >= 385 && p.y >= 249 ? belowPond.slice().reverse() : [];
    }

    waypoints(p,target) {
        const route = this.leaveWater(p);
        const [x,y] = route.at(-1) || [p.x,p.y];
        const [tx,ty] = target;
        if (x < 160 && tx < 160) return route;
        if (y >= 253 && ty >= 253) return route;
        const junction = x => [Math.min(296,Math.max(171,x)),164];
        if (y >= 251 && x > 310) route.push(belowPond[0]);
        if (x > 310 || x < 160 || y < 150 || y > 173) route.push(junction(x));
        if (tx > 310 || tx < 160 || ty < 150 || ty > 173) route.push(junction(tx));
        if (ty >= 253 && tx > 310) route.push(belowPond[0]);
        return route;
    }

    nearby(p, options) {
        if (traits.personalityOf(p.profile.personality).roam >= .5 || options.length < 4) return options;
        const sorted = options.slice().sort((a,b)=>Math.hypot(a[0]-p.x,a[1]-p.y)-Math.hypot(b[0]-p.x,b[1]-p.y));
        return sorted.slice(0,Math.ceil(sorted.length/2));
    }

    travel(p, place, directed = false, target = null) {
        if (!Object.hasOwn(stops,place) || (place === 'water' && !isFrog(p))) return false;
        target ||= this.spot(directed ? stops[place] : this.nearby(p,stops[place]),p);
        if (!target && !directed) {
            place = 'lawn';
            target = this.spot(stops.lawn,p);
        }
        if (!target) return false;
        let route;
        if (place === 'water') {
            route = this.leaveWater(p).length ? [target] : [...this.waypoints(p,belowPond[0]),...belowPond,target];
        } else route = [...this.waypoints(p,target),target];
        p.route = route;
        p.arriving = false;
        p.to = place;
        // A command during a visit reserves its destination but waits for the exit.
        if (p.place !== 'cottage') {
            p.action = 'walk';
            p.place = null;
        }
        return true;
    }

    direct(id, place) {
        const p = this.pets.get(id);
        if (!p || place === 'cottage' || (place && !this.travel(p,place,true))) return false;
        p.command = place;
        if (p.place === 'cottage') {
            if (!place) { p.route = []; p.to = null; }
            return true;
        }
        if (p === this.visitor) this.releaseDoor();
        if (!place && !p.arriving) Object.assign(p,{route:[], action:'idle', place:null, to:null, wait:.3});
        return true;
    }

    // A gesture holds the pet still while the renderer plays it once.
    gesture(p, name, action, seconds) {
        p.action = action;
        p.gesture = name;
        p.cue++;
        p.wait = seconds;
    }

    // Find a free spot next to a companion that is staying put, for clingy pets.
    besideFriend(p) {
        const friends = [...this.pets.values()].filter(q => q !== p && !q.leaving && !q.arriving &&
            q.depth === 0 && !q.route.length && q.place && q.place !== 'cottage' && q.place !== 'water');
        if (!friends.length) return false;
        const friend = friends[Math.floor(this.random()*friends.length)];
        const options = [];
        for (const [place,points] of Object.entries(stops)) {
            if (place === 'cottage' || place === 'water' || place === 'swing') continue;
            for (const point of points) {
                const d = Math.hypot(point[0]-friend.x,point[1]-friend.y);
                if (d >= 12 && d <= 42) options.push([place,point]);
            }
        }
        const target = this.spot(options.map(([,point])=>point),p);
        if (!target) return false;
        const [place] = options.find(([,point])=>point === target);
        if (!this.travel(p,place,true,target)) return false;
        p.with = friend.id;
        return true;
    }

    choose(p) {
        const key = p.profile.personality;
        const temperament = traits.personalityOf(key);
        p.with = null;
        if (p.hops > 0) {
            p.hops--;
            return this.gesture(p,'jump','hop',.62);
        }
        // Shy pets head indoors whenever the door is free.
        if (!this.visitor && this.nextVisit <= 0 && (key === 'shy' || this.random()<.22) && this.travel(p,'cottage',true)) {
            this.visitor = p;
            return;
        }
        // Have a snack where there is something to nibble, before moving on.
        if (!this.wet && snacks.includes(p.place) && !p.snacked && !isFrog(p) && this.random() < .35) {
            p.snacked = true;
            return this.gesture(p,'eat','eat',1.2);
        }
        // Calm pets mostly stay. Lively ones hop in place before setting out again.
        // Only a pet that has settled somewhere stays put; one leaving the cottage moves off the step.
        if (!this.wet && p.place && !(isFrog(p) && p.place !== 'water') && this.random() > temperament.roam) {
            if (this.random() < temperament.play) {
                p.hops = Math.floor(this.random()*3);
                return this.gesture(p,'jump','hop',.62);
            }
            p.action = ['tree','porch'].includes(p.place) ? 'rest' : 'idle';
            p.wait = (3 + this.random()*4)*temperament.dwell;
            return;
        }
        if (key === 'clingy' && !this.wet && this.random() < .5 && this.besideFriend(p)) return;
        let choices = {
            shy:['porch','tree','lawn'], gentle:['tree','tree','flowers','pond','lawn'],
            sleepy:['tree','porch','lawn','lawn','swing'], curious:['pond','flowers','farm','swing','tree'],
            lively:['pond','farm','flowers','swing','lawn'], clingy:['pond','farm','flowers','lawn','lawn'],
            chatty:['lawn','flowers','farm','pond','tree']
        }[key] || ['pond','tree','farm','porch','lawn','lawn','lawn'];
        if (this.wet) choices = ['porch','tree','porch','tree','lawn'];
        if (isFrog(p)) choices = [...choices,'water','water','water','pond'];
        const destination = choices[Math.floor(this.random()*choices.length)];
        this.travel(p,destination);
    }

    // Two friends run to the same place, one just behind the other.
    chase(a, b) {
        const places = ['pond','flowers','lawn','farm'];
        const place = places[Math.floor(this.random()*places.length)];
        if (!this.travel(a,place,true)) return false;
        if (!this.travel(b,place,true)) {
            a.route = []; a.action = 'idle'; a.wait = 1;
            return false;
        }
        for (const q of [a,b]) {
            q.run = true;
            q.with = null;
            q.cooldown = 25 + this.random()*15;
        }
        b.wait = .4;
        b.action = 'idle';
        return true;
    }

    tick(dt, kind, heldId = null, moment = {}) {
        const wet = ['rain','storm','snow'].includes(kind);
        const changed = wet && !this.wet;
        this.wet = wet;
        this.nextVisit -= dt;
        const free = [], departed = [];
        for (const p of this.pets.values()) {
            if (p.id === heldId && p.leaving) continue;
            if (p.visitor && p.id !== heldId && !p.leaving) {
                p.life -= dt;
                if (p.life <= 0 && p.place !== 'cottage') this.depart(p);
            }
            p.speaking = Math.max(0,p.speaking-dt);
            p.speech -= dt;
            if (p.speech <= 0 && !p.leaving && !p.arriving && p.place !== 'cottage') {
                const friend = [...this.pets.values()].some(q => q !== p && q.depth === 0 && Math.hypot(q.x-p.x,q.y-p.y) < 40);
                p.line = traits.speechLine(p.profile,{...moment,weather:kind,friend},this.random);
                p.speaking = 2.8;
                p.speech = traits.speechDelay(p.profile.personality,this.random);
            }
            p.cooldown -= dt;
            if (p.place === 'cottage') {
                this.advanceVisit(p,dt);
                continue;
            }
            if (changed && !p.leaving && !p.arriving && p !== this.visitor && !p.command && !['porch','tree'].includes(p.place)) {
                const shelters = this.random() < .5 ? ['porch','tree'] : ['tree','porch'];
                if (!this.travel(p,shelters[0],true)) this.travel(p,shelters[1],true);
            }
            if (p.action !== 'walk') {
                p.wait -= dt;
                if (p.wait <= 0) {
                    if (p.route.length) p.action = 'walk';
                    else this.choose(p);
                }
            }
            if (p.action === 'walk' && p.route.length) {
                const [x,y] = p.route[0];
                const dx = x-p.x, dy = y-p.y;
                const distance = Math.hypot(dx,dy);
                const step = dt * (p.command ? 53 : p.run ? Math.max(42,p.speed*2) : p.speed);
                if (Math.abs(dx) > .2) p.left = dx < 0;
                if (distance <= step) {
                    p.x = x; p.y = y;
                    p.route.shift();
                    if (!p.route.length) {
                        if (p.leaving) {
                            departed.push(p.id);
                            this.pets.delete(p.id);
                            continue;
                        }
                        p.arriving = false;
                        p.place = p.to;
                        p.snacked = false;
                        if (p.place === 'cottage') {
                            p.to = null;
                            p.action = 'opening';
                            p.wait = swing;
                            continue;
                        }
                        p.action = ['tree','porch'].includes(p.place) ? 'rest' : p.place === 'lawn' ? 'idle' : 'watch';
                        p.wait = ((p.command ? 9 : p.place === 'water' ? 12 : p.place === 'swing' ? 8 : p.action === 'rest' ? 6 : 2) + this.random()*3) * traits.personalityOf(p.profile.personality).dwell;
                        if (p.with) {
                            p.action = 'idle';
                            p.wait = 14 + this.random()*10;
                            const friend = this.pets.get(p.with);
                            if (friend) p.left = friend.x < p.x;
                        }
                        if (p.run) {
                            p.run = false;
                            this.gesture(p,'wave','hello',1.65);
                        }
                        if (p.command) p.cooldown = p.wait;
                        p.command = null;
                    }
                } else {
                    p.x += dx * step/distance; p.y += dy * step/distance;
                }
            }
            if (p.leaving || p.arriving || p === this.visitor || p.command || p.cooldown > 0 || !['walk','idle'].includes(p.action)) continue;
            const friend = free.find(q => q.cooldown <= 0 && Math.hypot(q.x-p.x,q.y-p.y) < 31);
            if (friend) {
                const playful = [p,friend].some(q => q.profile.personality === 'lively');
                if (playful && !this.wet && this.random() < .6 && this.chase(p,friend)) continue;
                for (const q of [p,friend]) {
                    this.gesture(q,'wave','hello',1.65);
                    q.cooldown = 13 + this.random()*9;
                    q.left = q === p ? p.x > friend.x : friend.x > p.x;
                }
            } else free.push(p);
        }
        return departed;
    }
}

if (typeof module !== 'undefined' && module.exports) module.exports = {Meadow, weatherKind, phaseAt};

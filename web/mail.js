'use strict';

// The archive references residents, never copies their pixels into the mail save.
function createMailbox(pets, imageFor, blocked) {
    const key = 'pixel-perch:mail:1';
    const delivery = byId('delivery'), letter = byId('letter'), list = byId('mail-list');
    const welcomeNotes = {
        gentle:['给你留了一半树荫','我在树下听了好久的风。最轻的那一阵，我夹在这封信里了。你拆开的时候，有没有吹到一点？'],
        shy:['在门口练习了三次','想当面跟你说声谢谢，可一见到你就忘词了。我把信投进去以后，又在信箱边等了一会儿。'],
        chatty:['有件事忘了告诉你','我跟花圃里的每一朵花都说了，我有家啦！走到最后一朵才想起来，最想告诉的人是你呀。'],
        lively:['我跑了两个来回','第一趟是想看看新家有多大。第二趟是因为跑到小路尽头，忽然很想回来见你！'],
        sleepy:['一块刚刚好的草地','果树下有块很软的草地。我在上面滚了两圈，决定只睡一半。另一半留给你，什么时候来都行。'],
        curious:['口袋里的第一件宝贝','我在池塘边捡到一颗像小月亮的石头。原来有了家，连捡到的小石头都有地方放啦。'],
        clingy:['坐在你旁边可以吗？','刚才走到岔路口，我试着往回看了一眼。想到以后都能在这儿见到你，回去的路就变得好短。']
    };
    const notes = [
        ['分你一小片云','刚才有朵云长得特别像面包。我去喊大家来看，回来它已经变成兔子了。你那边的天空，今天是什么样子？'],
        ['杯子碰了一下','我给自己倒了水，也给你摆了一只杯子。要是你手边刚好有水，我们隔着屏幕碰一下吧。叮！'],
        ['秋千还空着','我在秋千上晃了一下午，什么也没做，倒是把风都装进口袋了。今天要是有点累，就来分我一会儿秋千吧。'],
        ['今天过得怎么样？','我搬了两张小凳子，放在屋檐下。想说的话我听着，想安静一会儿的话，我们就一起看雨滴从叶尖滑下来。'],
        ['寄给你一盏小灯','小屋窗边的灯亮了。我把它画成一个小小的圆，留在这儿。今天没做完的事，明天再慢慢来吧。'],
        ['刚出炉的好消息','面包烤得有点歪，可掰开的时候好香。你今天有没有吃到什么喜欢的东西？我把脆脆的那一角留给你了。'],
        ['给肩膀放个小假','刚才我伸了一个特别长的懒腰，差点碰到树枝。你要不要也试试？我帮你看着山谷。']
    ];
    const cards = {
        christmas:['雪落在信封上','我把小屋和那棵挂满星星的树画给你了。窗里那盏灯是给你留的。圣诞快乐，愿你回家的路一直亮着。','雪山下的小屋亮着灯，松树顶上有一颗金星'],
        spring:['一盏花灯，两个愿望','我画了两盏小花灯。一盏祝你新春平安，另一盏空着，等你悄悄许个愿。','红灯笼挂在夕阳下，两盏花灯漂在水面'],
        halloween:['最甜的那颗给你','本来想画一张很吓人的贺卡，结果南瓜全笑了。万圣节快乐！糖果袋里最甜的那颗，我偷偷给你藏好了。','月亮下有三只笑眯眯的南瓜和一只小幽灵']
    };
    // Official mail belongs to the browser, not to an adopted companion. Its date
    // and receipt are independent of holiday selection and the care-note clock.
    const officialKey = 'pixel-perch:post-office:1';
    const officialLetter = byId('official-letter');
    const box = byId('tips'), mailbox = byId('open-help');
    const template = byId('envelope').content.firstElementChild;
    const archive = [];
    function today() {
        const date = new Date();
        return dayNumber(date.getFullYear(),date.getMonth()+1,date.getDate());
    }
    let writable = !blocked;
    function officeMail() {
        const first = {day:today(),read:false};
        try {
            const saved = JSON.parse(localStorage.getItem(officialKey));
            if (saved && Number.isInteger(saved.day) && Math.abs(saved.day) <= 100000000 &&
                typeof saved.read === 'boolean') return saved;
            localStorage.setItem(officialKey,JSON.stringify(first));
        } catch { /* The letter can still be read during this visit. */ }
        return first;
    }
    const official = officeMail();
    const officialRow = envelope(official,'宠物谷邮局','VS Code 安装须知');
    officialRow.id = 'mail-letter';
    list.after(officialRow);
    byId('official-date').textContent = dateLabel(official).replaceAll('-','.');

    function restore() {
        if (!pets.size || blocked) return;
        try {
            const saved = JSON.parse(localStorage.getItem(key) || '[]');
            if (!Array.isArray(saved)) throw Error();
            for (const m of saved) {
                if (!m || !pets.has(m.sender)) continue;
                if (!['welcome','care','holiday'].includes(m.kind) || typeof m.read !== 'boolean' ||
                    !(m.day === null || (Number.isInteger(m.day) && Math.abs(m.day) <= 100000000)) ||
                    !(m.card === 'none' || Object.hasOwn(cards,m.card)) ||
                    (m.kind === 'holiday' && m.card === 'none') ||
                    (m.kind === 'care' && (!Number.isInteger(m.note) || !notes[m.note]))) continue;
                archive.push(m);
            }
            // Don't send a second welcome to everyone upgrading from the single-letter version.
            const first = pets.keys().next().value;
            if (!archive.length && localStorage.getItem('pixel-perch:idev-letter:1') === first) {
                archive.push({kind:'welcome',sender:first,day:null,card:'none',read:true});
            }
        } catch { writable = false; }
    }
    function save() {
        if (!writable) return;
        try { localStorage.setItem(key,JSON.stringify(archive)); }
        catch { writable = false; }
    }
    function content(m) {
        const pet = pets.get(m.sender);
        if (m.kind === 'holiday') return cards[m.card];
        if (m.kind === 'care') return notes[m.note];
        const [title,text] = welcomeNotes[pet.personality];
        const opening = pet.kind === 'custom' ? '谢谢你把我画进山谷！' : '谢谢你让我住进山谷！';
        return [title,opening + text];
    }
    function dateLabel(m) {
        if (m.day === null) return '';
        return new Date(m.day*86400000).toISOString().slice(0,10);
    }
    function nextUnread() {
        return official.read ? archive.find(m=>!m.read) : official;
    }
    let lastHint;
    function refresh(newMail = false) {
        officialRow.classList.toggle('unread',!official.read);
        officialRow.setAttribute('aria-label',`${official.read ? '' : '未读，'}宠物谷邮局，带伙伴去 VS Code · 安装须知，${dateLabel(official)}`);
        const pending = nextUnread();
        mailbox.classList.toggle('has-mail',!!pending);
        mailbox.setAttribute('aria-label',pending ? '打开信箱，有未读来信' : '打开信箱');
        if (!newMail && pending === lastHint) return;
        lastHint = pending;
        if (pending) {
            const name = pending === official ? '宠物谷邮局' : pets.get(pending.sender).name;
            delivery.classList.toggle('official',pending === official);
            byId('delivery-name').textContent = name;
            delivery.setAttribute('aria-label',`拆开${name}的来信`);
        }
        valleyHints.mail(!!pending);
    }
    const rows = new Map();
    function envelope(m,sender,title) {
        const row = template.cloneNode(true);
        row.querySelector('bdi').textContent = sender;
        row.querySelector('.subject').textContent = title;
        const date = dateLabel(m);
        const time = row.querySelector('time');
        if (date) {
            time.dateTime = date;
            time.textContent = date.slice(5).replace('-','/');
        } else time.hidden = true;
        row.classList.toggle('unread',!m.read);
        row.setAttribute('aria-label',`${m.read ? '' : '未读，'}${sender}，${title}，${date}`);
        return row;
    }
    const stamps = new Map();
    function addRow(m) {
        const pet = pets.get(m.sender);
        const title = m.card === 'none' ? content(m)[0] : HOLIDAY_THEMES[m.card].label + ' · 手绘贺卡';
        const row = envelope(m,pet.name,title);
        if (!stamps.has(pet.id)) stamps.set(pet.id,imageFor(pet.kind,pet.pixels));
        row.querySelector('.stamp').style.backgroundImage = `url("${stamps.get(pet.id)}")`;
        row.classList.toggle('postcard',m.card !== 'none');
        row.onclick = ()=>open(m);
        list.prepend(row);
        rows.set(m,row);
    }
    function openOfficial() {
        byId('travel-guide').open = false;
        officialLetter.showModal();
        officialLetter.scrollTop = 0;
        if (official.read) return;
        official.read = true;
        refresh();
        try { localStorage.setItem(officialKey,JSON.stringify(official)); }
        catch { /* Keep the receipt in memory. */ }
    }
    function open(m) {
        const pet = pets.get(m.sender);
        const card = cards[m.card];
        const [title,text] = content(m);
        byId('letter-type').textContent = card ? '山谷手绘贺卡' : m.kind === 'care' ? '山谷问候' : '伙伴来信';
        byId('letter-date').textContent = dateLabel(m).replaceAll('-','.');
        byId('letter-title').textContent = title;
        byId('letter-greeting').textContent = text;
        const wish = byId('letter-wish');
        wish.textContent = card && m.kind === 'welcome' ? card[1] : '';
        wish.hidden = !wish.textContent;
        byId('postcard').toggleAttribute('hidden',!card);
        byId('card-description').textContent = card ? card[2] : '';
        for (const id of Object.keys(cards)) byId('card-'+id).classList.toggle('enclosed',m?.card === id);
        byId('letter-name').textContent = pet.name;
        byId('letter-stamp').style.backgroundImage = `url("${stamps.get(pet.id)}")`;
        letter.showModal();
        letter.scrollTop = 0;
        if (!m.read) {
            m.read = true;
            m.opened = today();
            const row = rows.get(m);
            row.classList.remove('unread');
            row.setAttribute('aria-label',row.getAttribute('aria-label').replace(/^未读，/,''));
            refresh();
            save();
        }
    }
    delivery.onclick = ()=>{
        const m = nextUnread();
        if (!m) return;
        if (m === official) openOfficial();
        else open(m);
        if (delivery.hidden) {
            const dialog = m === official ? officialLetter : letter;
            dialog.addEventListener('close',()=>{
                if (delivery.hidden) mailbox.focus({preventScroll:true});
            },{once:true});
        }
    };
    mailbox.onclick = ()=>{
        // Put the first notice on top until read. Never move a focused envelope while reading.
        if (official.read) list.after(officialRow);
        else list.before(officialRow);
        box.showModal();
        byId('inbox').scrollTop = 0;
    };
    byId('tips-close').onclick = ()=>box.close();
    box.addEventListener('click',event=>{ if (event.target === box) box.close(); });
    officialRow.onclick = byId('work-help').onclick = openOfficial;
    byId('official-close').onclick = () => officialLetter.close();
    byId('letter-close').onclick = ()=>letter.close();

    // One holiday drawing per season, including the part of Christmas in January.
    function enclosure(day, holiday) {
        if (holiday === 'none') return 'none';
        const seasonYear = d => {
            const date = new Date(d*86400000);
            return date.getUTCFullYear() - (holiday === 'christmas' && date.getUTCMonth() === 0 ? 1 : 0);
        };
        return archive.some(m=>m.card === holiday && seasonYear(m.day) === seasonYear(day)) ? 'none' : holiday;
    }
    function post(kind,sender,day,card,note) {
        const m = {kind,sender,day,card,note,read:false};
        archive.push(m);
        addRow(m);
        save();
        refresh(true);
    }
    function welcome(pet) {
        const day = today();
        post('welcome',pet.id,day,enclosure(day,holidayForDate()));
    }
    function check(day,holiday) {
        if (!pets.size) return;
        const last = archive.at(-1);
        // An unreadable archive would otherwise post the same welcome on every visit.
        if (!last) return writable ? welcome(pets.values().next().value) : undefined;
        if (last.day !== null && day <= last.day) return;
        const card = enclosure(day,holiday);
        const count = archive.filter(m=>m.kind !== 'welcome').length;
        const sender = [...pets.keys()][count % pets.size];
        if (card !== 'none') return post('holiday',sender,day,card);
        if (last.day === null && !last.opened) { last.opened = day; save(); return; }
        // No catch-up queue after time away. Wait for the last letter to be opened.
        if (archive.some(m=>!m.read)) return;
        const latest = archive.reduce((d,m)=>Number.isInteger(m.opened) ? Math.max(d,m.opened) : d,last.day);
        if (day-latest < 3+count%3) return;
        const index = archive.filter(m=>m.kind === 'care').length % notes.length;
        post('care',sender,day,'none',index);
    }
    restore();
    for (const m of archive) addRow(m);
    refresh();
    return {welcome,check};
}

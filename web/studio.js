(() => {
    'use strict';
    const studio = byId('studio');
    const file = byId('file');
    const name = byId('nickname');
    const note = byId('studio-note');
    const canvas = byId('portrait');
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const undo = [];
    let decoding = 0, busy = false, stroke;
    let draft;

    // Keep just the 32 × 32 RGBA4444 image, not original bytes or metadata.
    function pack() {
        const data = ctx.getImageData(0,0,32,32).data;
        let pixels = '', visible = false;
        for (let i=0; i<data.length; i+=4) {
            if (data[i+3] < 16) pixels += '0000';
            else {
                visible = true;
                for (let c=0; c<4; c++) pixels += (data[i+c] >> 4).toString(16);
            }
        }
        return visible ? pixels : null;
    }

    function controls() {
        byId('adopt').disabled = busy || !!stroke || !home.canAdopt('custom') ||
            !home.validName(name.value.trim()) || !pack();
        byId('undo').disabled = busy || !undo.length;
        byId('browse').disabled = busy;
        if (home.full) note.textContent = '家园已住满 12 只伙伴，暂时不能再留下新伙伴。';
    }

    function draw(image) {
        const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
        const scale = 32/Math.max(width,height);
        const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
        ctx.imageSmoothingEnabled = scale<1;
        ctx.clearRect(0,0,32,32);
        ctx.drawImage(image,Math.floor((32-w)/2),32-h,w,h);
    }

    function remember() {
        undo.push(ctx.getImageData(0,0,32,32));
        if (undo.length > 30) undo.shift();
    }

    function open() {
        ++decoding;
        busy = false;
        stroke = null;
        ctx.clearRect(0,0,32,32);
        if (draft) ctx.putImageData(draft.image,0,0);
        byId('studio-title').textContent = '画一只伙伴';
        byId('editor').hidden = false;
        byId('preview').classList.add('drawing');
        byId('erase').setAttribute('aria-pressed','false');
        byId('trait').textContent = '在格子里画，或选一张图再修改。支持 PNG、JPEG、WebP（5 MB 以内）。';
        name.value = draft?.name || '';
        note.textContent = '仅在本机制作，原图不会上传。';
        controls();
        studio.showModal();
        studio.scrollTop = 0;
    }

    function close(kept = false) {
        draft = kept ? null : {image:ctx.getImageData(0,0,32,32),name:name.value};
        if (kept) undo.length = 0;
        decoding++;
        stroke = null;
        studio.close();
        valleyApp.focus(null);
    }

    byId('make').onclick = () => open();
    byId('cancel').onclick = byId('close').onclick = () => close();
    studio.oncancel = event => { event.preventDefault(); close(); };
    byId('browse').onclick = () => file.click();
    name.oninput = controls;
    file.onchange = async () => {
        const source = file.files[0];
        file.value = '';
        if (!source) return;
        const version = ++decoding;
        busy = true; controls();
        note.textContent = '正在本机生成像素预览…';
        let bitmap;
        try {
            if (!['image/png','image/jpeg','image/webp'].includes(source.type) || source.size>5*1024*1024) throw Error();
            const magic = String.fromCharCode(...new Uint8Array(await source.slice(0,12).arrayBuffer()));
            if (!(magic.startsWith('\x89PNG\r\n\x1a\n') || magic.startsWith('\xff\xd8\xff') ||
                (magic.startsWith('RIFF') && magic.endsWith('WEBP')))) throw Error();
            bitmap = await createImageBitmap(source);
            if (decoding !== version) return;
            if (bitmap.width*bitmap.height>16000000) throw Error();
            remember(); draw(bitmap);
            if (!pack()) { ctx.putImageData(undo.pop(),0,0); throw Error(); }
            note.textContent = '像素预览已生成，可以继续在画布上修改。原图不会上传。';
        } catch {
            if (decoding === version) note.textContent = '图片无效、全透明或过大。请换一张 5 MB、1600 万像素以内的 PNG、JPEG 或 WebP。';
        } finally {
            bitmap?.close();
            if (decoding === version) { busy = false; controls(); }
        }
    };

    const erase = byId('erase');
    erase.onclick = () => erase.setAttribute('aria-pressed',String(erase.getAttribute('aria-pressed') !== 'true'));
    byId('color').oninput = () => erase.setAttribute('aria-pressed','false');
    byId('undo').onclick = () => { if (undo.length) ctx.putImageData(undo.pop(),0,0); controls(); };
    function paint(e) {
        if (stroke?.pointer !== e.pointerId) return;
        const r = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX-r.left)*32/r.width), y = Math.floor((e.clientY-r.top)*32/r.height);
        if (x<0 || x>=32 || y<0 || y>=32) return;
        const dx = x-(stroke.x ?? x), dy = y-(stroke.y ?? y);
        const steps = Math.max(1,Math.abs(dx),Math.abs(dy));
        ctx.fillStyle = byId('color').value;
        for (let i=0; i<=steps; i++) {
            const px = Math.round(x-dx*i/steps), py = Math.round(y-dy*i/steps);
            if (erase.getAttribute('aria-pressed') === 'true') ctx.clearRect(px,py,1,1);
            else ctx.fillRect(px,py,1,1);
        }
        stroke.x=x; stroke.y=y;
    }
    canvas.onpointerdown = e => {
        if (busy || !e.isPrimary || e.button !== 0) return;
        remember(); stroke = {pointer:e.pointerId};
        canvas.setPointerCapture(e.pointerId); paint(e); controls();
    };
    canvas.onpointermove = paint;
    canvas.onlostpointercapture = () => { stroke = null; controls(); };
    byId('adopt').onclick = () => {
        if (home.adopt('custom',name.value.trim(),pack())) close(true);
    };
})();

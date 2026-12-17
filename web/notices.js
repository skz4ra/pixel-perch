'use strict';

const valleyHints = (() => {
    const delivery = byId('delivery'), visitor = byId('visitor-hint');
    let current, timer, waitingMail = false, waitingGuest = null;

    function hide() {
        clearTimeout(timer);
        if (!current) return;
        current.hidden = true;
        current.classList.remove('departing');
        current = null;
    }
    function dismiss() {
        if (current === delivery && delivery.matches(':focus, :hover')) return;
        current.classList.add('departing');
        timer = setTimeout(()=>{ hide(); showNext(); },400);
    }
    function showNext() {
        if (current || document.hidden || document.querySelector('dialog[open]')) return;
        if (waitingMail) {
            waitingMail = false;
            current = delivery;
        } else if (waitingGuest) {
            const {id,text} = waitingGuest;
            waitingGuest = null;
            if (!home.isVisiting(id)) return;
            byId('visitor-text').textContent = text;
            current = visitor;
        } else return;
        current.hidden = false;
        timer = setTimeout(dismiss,current === delivery ? 6100 : 4100);
    }
    function mail(unread) {
        waitingMail = unread;
        if (current === delivery) hide();
        showNext();
    }
    function guest(id,text) {
        // A glimpse, not a running log. Don't replay arrivals after a long visit indoors.
        if (document.hidden || document.querySelector('dialog[open]')) return;
        waitingGuest = {id,text};
        showNext();
    }
    function resume() {
        if (current !== delivery) return;
        clearTimeout(timer);
        timer = setTimeout(dismiss,1200);
    }
    delivery.addEventListener('blur',resume);
    delivery.addEventListener('pointerleave',resume);
    document.addEventListener('close',showNext,true);
    document.addEventListener('visibilitychange',()=>{
        if (document.hidden) {
            if (current === delivery) waitingMail = true;
            waitingGuest = null;
            hide();
        } else showNext();
    });
    return {mail,guest};
})();

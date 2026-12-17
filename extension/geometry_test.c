#include <assert.h>
#include <stdio.h>
#include "geometry.h"
#include "companion.h"

int main(void) {
    char petData[4097];
    uint32_t sprite[1024];
    memset(petData, '0', 4096); petData[4096] = 0;
    assert(!readCompanion(petData, sprite));
    memcpy(petData + 4092, "f008", 4);
    assert(readCompanion(petData, sprite) && sprite[0] == 0 && sprite[1023] == 0x88880000u);
    petData[0] = 'x';
    assert(!readCompanion(petData, sprite) && !readCompanion("fff", sprite));
    const Box window = {-16, 54, 1476, 889};
    const Box input = {502, 727, 1238, 847};
    const Box tool = {502, 690, 707, 719};
    const Box full = {502, 690, 1238, 719};
    Box out;
    assert(place(input, window, &tool, 1, 96, 0, &out));
    assert(out.left == 849 && out.right == 891 && out.top == 697 && out.bottom == 727);
    assert(place(input, window, &tool, 1, 96, -100, &out) && out.left == 749);
    assert(place(input, window, &tool, 1, 96, 100, &out) && out.left == 949);
    assert(place(input, window, &tool, 1, 96, -4096, &out) && out.left == 715);
    assert(place(input, window, &tool, 1, 96, 4096, &out) && out.left == 1180);
    assert(!place(input, window, &full, 1, 96, 0, &out));
    Box items[] = {{850, 697, 900, 726}, {780, 700, 800, 723}};
    assert(place(input, window, items, 2, 96, 0, &out) && out.left == 908);
    assert(!place((Box){502, 720, 540, 847}, window, NULL, 0, 96, 0, &out));
    assert(!place((Box){502, 70, 1238, 847}, window, NULL, 0, 96, 0, &out));
    assert(place((Box){-1500, 600, -600, 820}, (Box){-1920, 0, 0, 1080}, NULL, 0, 144, 100, &out));
    assert(out.left == -931 && out.right == -868 && out.bottom == 600 && out.top == 555);
    assert(place(input, window, NULL, 0, 192, 0, &out));
    assert(out.left == 828 && out.top == 667 && out.bottom == 727);
    assert(keep(1, 1000, 1450) && !keep(1, 1000, 1700) && !keep(0, 1000, 1010));
    assert(coversComposer(L"group/questionnaire relative flex"));
    assert(coversComposer(L"group/questionnaire-choice relative"));
    assert(coversComposer(L"fixed group/drawer-popup z-50"));
    assert(coversComposer(L"!size-full cursor-grab active:cursor-grabbing"));
    assert(coversComposer(L"!inset-0 !size-full !max-h-none !max-w-none"));
    assert(coversComposer(L"fixed inset-0 z-50 min-h-dvh ease-drawer"));
    assert(!coversComposer(L"fixed inset-0 z-50"));
    for (int dpi = 96; dpi <= 192; dpi += 48) {
        for (int offset = -400; offset <= 400; offset += 100) {
            assert(place(input, window, NULL, 0, dpi, offset, &out));
            int x = edgeProbeX(input, out, dpi);
            assert(x >= input.left && x < input.right && (x < out.left || x >= out.right));
        }
    }
    assert(!coversComposer(NULL) && !coversComposer(L"ProseMirror cursor-text"));
    assert(tokenPrefix(L"inputContainer_cKsPxg wrap", L"inputContainer_"));
    assert(tokenPrefix(L"messageInput_cKsPxg", L"messageInput_"));
    // VS Code Chat, class lists as VS Code 1.148 exposes them.
    assert(chatBox(L"chat-input-container") && !chatBox(L"chat-input-container-wrapper"));
    assert(chatHost(L"interactive-input-part chat-input-surface-stack chat-pet-host"));
    assert(chatEditor(L"native-edit-context") && chatEditor(L"inputarea monaco-mouse-cursor-text"));
    assert(!chatEditor(L"monaco-editor no-user-select"));
    assert(coversComposer(L"context-view monaco-component") && coversComposer(L"quick-input-widget show-file-icons"));
    assert(coversComposer(L"editor-widget suggest-widget visible") && coversComposer(L"notification-toast notification-fade-in-done"));
    assert(!coversComposer(L"chat-input-notice chat-input-notification-widget"));
    {
        // A sign-in notice sits flush on the input; the pet sits on the notice.
        Box input = {1157, 721, 1422, 825};
        Box layers[] = {{1157, 604, 1422, 851}, {1157, 608, 1422, 721}, {1157, 825, 1422, 825}};
        Box stacked = input;
        stacked.top = stackTop(input, layers, 3);
        assert(stacked.top == 608);
        int probe = composerProbeY(input, 96);
        assert(probe == 737 && probe >= input.top && probe < input.bottom);
        assert(composerProbeY(stacked, 96) < input.top);
        Box narrow[] = {{1157, 650, 1200, 721}};
        assert(stackTop(input, narrow, 1) == 721);
        Box gap[] = {{1157, 600, 1422, 715}};
        assert(stackTop(input, gap, 1) == 721);
        assert(stackTop(input, NULL, 0) == 721);
    }
    assert(!tokenPrefix(L"inputContainerBackground_cKsPxg", L"inputContainer_"));
    assert(!tokenPrefix(L"messageInputContainer_cKsPxg", L"messageInput_"));
    assert(!tokenPrefix(L"foo inputContainer_cKsPxg", L"inputContainerBackground_"));
    assert(!tokenPrefix(NULL, L"inputContainer_"));
    assert(!coversComposer(L"active:cursor-grab !size-full group/questionnaire-help"));
    assert(!coversComposer(L"cursor-grab") && !coversComposer(L"!inset-0"));
    assert(retainAnchor(MISSED, 1000, 1450) && !retainAnchor(MISSED, 1000, 1700));
    assert(!retainAnchor(COVERED, 1000, 1001) && !retainAnchor(UNAVAILABLE, 1000, 1001));
    assert(!retainAnchor(MISSED, 0, 100) && place(input, window, NULL, 0, 96, 100, &out) && out.left == 949);
    assert(dragLeft(input, 749, 96) == 749 && dragOffset(input, 749, 96) == -100);
    assert(dragLeft(input, 0, 96) == 518 && dragLeft(input, 5000, 96) == 1180);
    assert(dragOffset(input, 1180, 96) == 331 && place(input, window, NULL, 0, 96, 331, &out) && out.left == 1180);
    assert(dragOffset(input, 518, 96) == -331 && place(input, window, NULL, 0, 96, -331, &out) && out.left == 518);
    const Box wide = {-1500, 600, -600, 820};
    assert(dragOffset(wide, -931, 144) == 100 && dragLeft(wide, -2000, 144) == -1476);
    const Box idev = {1, 33, 1493, 868}, chat = {519, 706, 1255, 826}, home = {519, 481, 1255, 601};
    int chatHit = 0, homeHit = 0;
    for (int row = 0; row < SEED_ROWS; ++row) {
        int y = seedY(idev, row, 96);
        chatHit |= y >= chat.top && y < chat.bottom;
        homeHit |= y >= home.top && y < home.bottom;
    }
    assert(chatHit && homeHit);
    Box art = mascotBox(home, 96);
    assert(art.left == 1143 && art.right == 1267 && art.top == 394 && art.bottom == 518);
    assert(place(home, idev, &art, 1, 96, 276, &out) && out.right <= art.left - 8 && out.left == 1093);
    // Release time determines the launch, even if the pointer has not moved.
    assert(springDrag(299, -3) && !springDrag(300, 10) && !springDrag(200, 2));
    SpringHop tap = springHop(299, 0, 200, 200, 100);
    assert(tap.distance == 0 && springFrame(tap, 0).lift == 0);
    assert(springFrame(tap, 90).lift == 10.5 && springFrame(tap, 180).lift == 14);
    assert(springFrame(tap, 360).done && springFrame(tap, 360).lift == 0);
    assert(springSquash(299) == 0 && springSquash(300) > 0 && springSquash(500) < springSquash(800));
    assert(springSquash(1100) == springSquash(60000));
    SpringHop half = springHop(700, 0, 300, 300, 100);
    SpringHop fullJump = springHop(1100, -10, 300, 300, 100);
    assert(half.distance == 140 && fullJump.distance == -224 && fullJump.height > half.height);
    assert(springHop(60000, 0, 500, 300, 100).distance == -224);
    assert(springHop(1100, 10, 500, 70, 100).distance == 70);
    assert(springHop(1100, 0, 0, 0, 8).distance == 0 && springHop(1100, 0, 0, 0, 8).height == 8);
    SpringFrame peak = springFrame(fullJump, fullJump.flight / 2);
    assert(peak.dx == -112 && peak.lift == fullJump.height && peak.squash == 0);
    SpringFrame contact = springFrame(fullJump, fullJump.flight + 40);
    assert(contact.dx == -224 && contact.lift == 0 && contact.squash > 0 && !contact.done);
    SpringFrame rest = springFrame(fullJump, 1200);
    assert(rest.done && rest.squash == 0 && rest.dx == -224 && rest.lift == 0);
    for (int dpi = 96; dpi <= 192; dpi += 48) {
        Box bounds = {0, 0, px(800, dpi), px(780, dpi)};
        Box field = {0, px(560, dpi), px(800, dpi), px(760, dpi)};
        Box button = {px(450, dpi), px(530, dpi), px(500, dpi), px(555, dpi)};
        assert(place(field, bounds, &button, 1, dpi, 0, &out));
        Runway space = runway(field, out, &button, 1, dpi);
        assert(space.left == px(16, dpi) && space.right == button.left - px(8, dpi) - px(42, dpi));
        SpringHop jump = panelHop(space, out, bounds.top, dpi, 1100, 0);
        assert(jump.distance == -224);
        int landing = out.left + (int)(jump.distance * dpi / 96);
        assert(dragOffset(field, landing, dpi) == -224);
    }
    puts("通过：Windows 追问/图片前景判定、上沿复核、位置、左右限位、控件避让、无空间隐藏、负坐标、100/150/200% 缩放、短时丢失、拖动回写和点击跳跃");
}

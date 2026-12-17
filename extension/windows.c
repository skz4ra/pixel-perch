#define COBJMACROS
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0a00
#include <windows.h>
#include <ole2.h>
#include <initguid.h>
#include <uiautomation.h>
#include <stdio.h>
#include <wchar.h>
#include "geometry.h"
#include "sprite.h"
#include "companion.h"

static uint32_t companion[1024];
static BOOL custom;

// UI Automation runs on an MTA thread that owns no windows. Never request text,
// selections, names or values. Only walk the hit path and the composer's toolbar.
typedef IUIAutomationElement Element;
static IUIAutomation *automation;
static IUIAutomationTreeWalker *walker;
static Element *border, *host;
static HWND panel;
static volatile LONG offset;

typedef struct {
    HWND owner;
    RECT window;
    Box frame, input;
    Runway space;
    int dpi;
    LONG offset;
    ULONGLONG seen;
} Placement;
static SRWLOCK lock = SRWLOCK_INIT;
static Placement current;
static Box measured; // Actual editor, not the expanded area used to place the pet.
static Runway measuredSpace;
static LONG measuredOffset;

static void release(Element **item) {
    if (*item) IUIAutomationElement_Release(*item);
    *item = NULL;
}

static void clearAnchor(void) {
    release(&border);
    release(&host);
}

// The editor hosting the extension: iDev unless the extension names its own program file.
static WCHAR hostExe[130] = L"iDev.exe";

static BOOL isHost(HWND window) {
    DWORD pid = 0;
    if (!window || !IsWindowVisible(window) || IsIconic(window)) return FALSE;
    GetWindowThreadProcessId(window, &pid);
    HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!process) return FALSE;
    WCHAR path[1024];
    DWORD size = ARRAYSIZE(path);
    BOOL ok = QueryFullProcessImageNameW(process, 0, path, &size);
    CloseHandle(process);
    const WCHAR *name = ok ? wcsrchr(path, L'\\') : NULL;
    return name && !_wcsicmp(name + 1, hostExe);
}

static BOOL frameOf(Element *node, Box *box) {
    RECT r;
    if (FAILED(IUIAutomationElement_get_CurrentBoundingRectangle(node, &r))) return FALSE;
    *box = (Box){r.left, r.top, r.right, r.bottom};
    return TRUE;
}

static enum Reading hitTest(HWND owner, POINT p, BOOL findEditor) {
    HWND under = WindowFromPoint(p);
    if (!under || GetAncestor(under, GA_ROOT) != owner) return MISSED;
    Element *node = NULL, *candidate = NULL, *chat = NULL;
    if (FAILED(IUIAutomation_ElementFromPoint(automation, p, &node))) return MISSED;
    for (int depth = 0; node && depth < 24; ++depth) {
        BSTR classes = NULL;
        IUIAutomationElement_get_CurrentClassName(node, &classes);
        if (coversComposer(classes)) {
            SysFreeString(classes);
            release(&candidate);
            release(&chat);
            release(&node);
            return COVERED;
        }
        if (findEditor && !chat && chatBox(classes)) {
            chat = node;
            IUIAutomationElement_AddRef(chat);
        }
        if (findEditor && chat && chatHost(classes)) {
            Box box;
            BOOL inside = frameOf(chat, &box) && p.x >= box.left && p.x < box.right && p.y >= box.top && p.y < box.bottom;
            SysFreeString(classes);
            if (inside) {
                clearAnchor();
                border = chat;
                host = node;
                release(&candidate);
                return FOUND;
            }
            break;
        }
        if (findEditor && !candidate && token(classes, L"cursor-text") && token(classes, L"border-2")) {
            candidate = node;
            IUIAutomationElement_AddRef(candidate);
        }
        if (findEditor && tokenPrefix(classes, L"inputContainer_")) {
            Box box;
            BOOL inside = frameOf(node, &box) && p.x >= box.left && p.x < box.right && p.y >= box.top && p.y < box.bottom;
            SysFreeString(classes);
            if (inside) {
                clearAnchor();
                border = node;
                host = node;
                IUIAutomationElement_AddRef(border);
                IUIAutomationElement_AddRef(host);
                release(&candidate);
                release(&chat);
                release(&node);
                return FOUND;
            }
            break;
        }
        BOOL found = candidate && token(classes, L"mission-composer");
        SysFreeString(classes);
        if (found) {
            Box box;
            if (frameOf(candidate, &box) && p.x >= box.left && p.x < box.right && p.y >= box.top && p.y < box.bottom) {
                clearAnchor();
                border = candidate;
                host = node;
                release(&chat);
                return FOUND;
            }
            break;
        }
        if (!findEditor) {
            CONTROLTYPEID type = 0;
            if (SUCCEEDED(IUIAutomationElement_get_CurrentControlType(node, &type)) && type == UIA_DocumentControlTypeId) break;
        }
        Element *parent = NULL;
        IUIAutomationTreeWalker_GetParentElement(walker, node, &parent);
        release(&node);
        node = parent;
    }
    release(&candidate);
    release(&chat);
    release(&node);
    return MISSED;
}

static int codeEditor(const wchar_t *classes) { return tokenPrefix(classes, L"messageInput_"); }

static BOOL hasCodeEditor(Element *node, int depth, int *budget, int (*match)(const wchar_t *)) {
    if (depth > 4 || --*budget < 0) return FALSE;
    Element *child = NULL;
    if (FAILED(IUIAutomationTreeWalker_GetFirstChildElement(walker, node, &child))) return FALSE;
    while (child) {
        if (--*budget < 0) { release(&child); return FALSE; }
        BSTR classes = NULL;
        IUIAutomationElement_get_CurrentClassName(child, &classes);
        BOOL editor = match(classes);
        SysFreeString(classes);
        if (editor) { release(&child); return TRUE; }
        if (hasCodeEditor(child, depth + 1, budget, match)) { release(&child); return TRUE; }
        Element *next = NULL;
        HRESULT hr = IUIAutomationTreeWalker_GetNextSiblingElement(walker, child, &next);
        release(&child);
        if (FAILED(hr)) return FALSE;
        child = next;
    }
    return FALSE;
}

static BOOL hasEditor(void) {
    BSTR classes = NULL;
    IUIAutomationElement_get_CurrentClassName(border, &classes);
    BOOL code = tokenPrefix(classes, L"inputContainer_"), vscode = chatBox(classes);
    SysFreeString(classes);
    if (code || vscode) {
        int budget = 64;
        return hasCodeEditor(border, 0, &budget, vscode ? chatEditor : codeEditor);
    }
    Element *child = NULL;
    IUIAutomationTreeWalker_GetFirstChildElement(walker, border, &child);
    for (int i = 0; child && i < 24; ++i) {
        BSTR classes = NULL;
        IUIAutomationElement_get_CurrentClassName(child, &classes);
        BOOL editor = token(classes, L"ProseMirror");
        SysFreeString(classes);
        if (editor) { release(&child); return TRUE; }
        Element *next = NULL;
        IUIAutomationTreeWalker_GetNextSiblingElement(walker, child, &next);
        release(&child);
        child = next;
    }
    release(&child);
    return FALSE;
}

typedef struct { Box band, blocks[48]; int visited, count; } Toolbar;

// The host's direct children that are visible layers of the VS Code input stack.
static int raiseOverStack(Box box) {
    Box layers[16];
    int count = 0;
    Element *child = NULL;
    if (FAILED(IUIAutomationTreeWalker_GetFirstChildElement(walker, host, &child))) return box.top;
    while (child && count < (int)ARRAYSIZE(layers)) {
        BSTR classes = NULL;
        IUIAutomationElement_get_CurrentClassName(child, &classes);
        BOOL skip = token(classes, L"hidden") || token(classes, L"chat-pet-overlay");
        SysFreeString(classes);
        BOOL offscreen = FALSE;
        Box b;
        if (!skip && SUCCEEDED(IUIAutomationElement_get_CurrentIsOffscreen(child, &offscreen)) && !offscreen &&
            frameOf(child, &b)) layers[count++] = b;
        Element *next = NULL;
        HRESULT hr = IUIAutomationTreeWalker_GetNextSiblingElement(walker, child, &next);
        release(&child);
        if (FAILED(hr)) break;
        child = next;
    }
    release(&child);
    return stackTop(box, layers, count);
}

static BOOL collect(Element *parent, int depth, Toolbar *bar) {
    Element *child = NULL;
    if (FAILED(IUIAutomationTreeWalker_GetFirstChildElement(walker, parent, &child))) return FALSE;
    while (child) {
        Box b;
        if (++bar->visited > 48 || !frameOf(child, &b)) { release(&child); return FALSE; }
        if (b.bottom > b.top && b.right > b.left && b.bottom > bar->band.top && b.top < bar->band.bottom &&
            b.left < bar->band.right && b.right > bar->band.left) {
            CONTROLTYPEID type = 0;
            if (FAILED(IUIAutomationElement_get_CurrentControlType(child, &type))) { release(&child); return FALSE; }
            if (depth < 3 && (type == UIA_GroupControlTypeId || type == UIA_PaneControlTypeId || type == UIA_CustomControlTypeId)) {
                if (!collect(child, depth + 1, bar)) { release(&child); return FALSE; }
            } else {
                bar->blocks[bar->count++] = b;
            }
        }
        Element *next = NULL;
        HRESULT hr = IUIAutomationTreeWalker_GetNextSiblingElement(walker, child, &next);
        release(&child);
        if (FAILED(hr)) { release(&next); return FALSE; }
        child = next;
    }
    return TRUE;
}

static enum Reading measure(RECT win, int dpi, Box *out) {
    BOOL hidden = FALSE;
    Box box, container;
    if (!border || !host || FAILED(IUIAutomationElement_get_CurrentIsOffscreen(border, &hidden)) ||
        !frameOf(border, &box) || !frameOf(host, &container)) return MISSED;
    if (hidden || box.bottom <= box.top || box.right <= box.left || container.bottom <= box.top ||
        container.top >= box.bottom || container.right <= box.left || container.left >= box.right) return UNAVAILABLE;
    if (!hasEditor()) return MISSED;
    const Box input = box;
    BSTR kind = NULL;
    IUIAutomationElement_get_CurrentClassName(host, &kind);
    BOOL vscode = chatHost(kind);
    SysFreeString(kind);
    if (vscode) box.top = raiseOverStack(box);
    Toolbar bar = {.band = {box.left, box.top - px(38, dpi), box.right, box.top}};
    if (!collect(host, 0, &bar)) return MISSED;
    BSTR classes = NULL;
    IUIAutomationElement_get_CurrentClassName(host, &classes);
    if (token(classes, L"is-home") && bar.count < (int)ARRAYSIZE(bar.blocks)) bar.blocks[bar.count++] = mascotBox(box, dpi);
    SysFreeString(classes);
    Box window = {win.left, win.top, win.right, win.bottom};
    measured = input;
    measuredOffset = InterlockedCompareExchange(&offset, 0, 0);
    if (!place(box, window, bar.blocks, bar.count, dpi, measuredOffset, out)) return UNAVAILABLE;
    measuredSpace = runway(box, *out, bar.blocks, bar.count, dpi);
    return FOUND;
}

static enum Reading verifyLedge(HWND window, int dpi, Box frame) {
    POINT lip = {edgeProbeX(measured, frame, dpi), (frame.top + frame.bottom) / 2};
    return hitTest(window, lip, FALSE) == COVERED ? COVERED : FOUND;
}

static enum Reading locate(HWND window, RECT win, int dpi, int *phase, Box *out) {
    // Follow the focused composer first so two Ducc panels in one window hand
    // the pet to whichever input currently has focus.
    Element *focused = NULL;
    if (SUCCEEDED(IUIAutomation_GetFocusedElement(automation, &focused)) && focused) {
        Box fb;
        if (frameOf(focused, &fb) && fb.right > fb.left && fb.bottom > fb.top) {
            POINT point = {(fb.left + fb.right) / 2, (fb.top + fb.bottom) / 2};
            enum Reading state = hitTest(window, point, TRUE);
            release(&focused);
            if (state == FOUND) {
                state = measure(win, dpi, out);
                if (state == FOUND) return verifyLedge(window, dpi, *out);
                if (state != MISSED) return state;
            }
        } else {
            release(&focused);
        }
    }
    // Re-hit the foreground inside the editor, below our own layered window.
    // A readable cached element is not proof that it is still on top.
    if (border) {
        POINT probe = {(measured.left + measured.right) / 2, composerProbeY(measured, dpi)};
        enum Reading state = hitTest(window, probe, TRUE);
        if (state == FOUND) state = measure(win, dpi, out);
        if (state == FOUND) return verifyLedge(window, dpi, *out);
        if (state != MISSED) return state;
    }
    static const int percent[] = {56, 84, 18, 38, 91, 9, 70};
    Box w = {win.left, win.top, win.right, win.bottom};
    int y = seedY(w, *phase, dpi);
    *phase = (*phase + 1) % SEED_ROWS;
    // The middle column at every row first, then one full row per tick.
    for (int i = 0; i < SEED_ROWS + (int)ARRAYSIZE(percent); ++i) {
        POINT p = i < SEED_ROWS ? (POINT){(win.left + win.right) / 2, seedY(w, i, dpi)}
                                : (POINT){win.left + MulDiv(win.right - win.left, percent[i - SEED_ROWS], 100), y};
        if (GetForegroundWindow() != window) return UNAVAILABLE;
        enum Reading state = hitTest(window, p, TRUE);
        if (state == COVERED) return state;
        if (state != FOUND) continue;
        state = measure(win, dpi, out);
        if (state != FOUND) return state;
        POINT center = {(measured.left + measured.right) / 2, composerProbeY(measured, dpi)};
        if (hitTest(window, center, FALSE) == COVERED) return COVERED;
        return verifyLedge(window, dpi, *out);
    }
    return MISSED;
}

static DWORD WINAPI locateLoop(void *unused) {
    (void)unused;
    if (FAILED(CoInitializeEx(NULL, COINIT_MULTITHREADED)) ||
        FAILED(CoCreateInstance(&CLSID_CUIAutomation, NULL, CLSCTX_INPROC_SERVER, &IID_IUIAutomation, (void **)&automation)) ||
        FAILED(IUIAutomation_get_RawViewWalker(automation, &walker))) ExitProcess(2);
    Placement last = {0};
    int phase = 0;
    for (;;) {
        HWND window = GetForegroundWindow();
        RECT bounds;
        if (!isHost(window) || !GetWindowRect(window, &bounds)) {
            clearAnchor(); last = (Placement){0};
        } else {
            if (window != last.owner || !EqualRect(&bounds, &last.window)) {
                clearAnchor(); phase = 0;
                last = (Placement){.owner = window, .window = bounds};
            }
            Box result;
            int dpi = GetDpiForWindow(window);
            if (!dpi) dpi = 96;
            enum Reading state = locate(window, bounds, dpi, &phase, &result);
            if (state == FOUND && GetForegroundWindow() == window) {
                last.frame = result;
                last.input = measured;
                last.space = measuredSpace;
                last.dpi = dpi;
                last.offset = measuredOffset;
                last.seen = GetTickCount64();
            } else if (!retainAnchor(state, last.seen, GetTickCount64())) {
                if (state != COVERED) clearAnchor();
                last.seen = 0;
            }
        }
        AcquireSRWLockExclusive(&lock);
        current = last;
        ReleaseSRWLockExclusive(&lock);
        Sleep(200);
    }
}

// `squash` physical rows come off the top; the body keeps its width and its feet stay put.
static BOOL draw(Box box, int squash) {
    int w = box.right - box.left, h = box.bottom - box.top;
    int body = h - (squash < 0 ? 0 : squash < h ? squash : h - 1), lid = h - body;
    BITMAPINFO info = {0};
    info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    info.bmiHeader.biWidth = w;
    info.bmiHeader.biHeight = -h;
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    DWORD *pixels = NULL;
    HDC dc = CreateCompatibleDC(NULL);
    if (!dc) return FALSE;
    HBITMAP bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, (void **)&pixels, NULL, 0);
    if (!bitmap) { DeleteDC(dc); return FALSE; }
    HGDIOBJ old = SelectObject(dc, bitmap);
    for (int y = 0; y < h; ++y) {
        int row = y - lid;
        for (int x = 0; x < w; ++x) {
            if (row < 0) { pixels[y * w + x] = 0; continue; }
            if (custom) {
                int dx = x - (w - h) / 2;
                pixels[y * w + x] = dx < 0 || dx >= h ? 0 : companion[((2*row+1)*16/body)*32 + (2*dx+1)*16/h];
            } else pixels[y * w + x] = sprite[((2*row + 1) * 5 - 1) / (2*body)][((2*x + 1) * 17 - 1) / (2*w)];
        }
    }
    POINT pos = {box.left, box.top}, origin = {0};
    SIZE size = {w, h};
    BLENDFUNCTION blend = {AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
    BOOL ok = UpdateLayeredWindow(panel, NULL, &pos, &size, dc, &origin, 0, &blend, ULW_ALPHA);
    SelectObject(dc, old);
    DeleteObject(bitmap);
    DeleteDC(dc);
    return ok;
}

static Placement snapshot(void) {
    AcquireSRWLockShared(&lock);
    Placement p = current;
    ReleaseSRWLockShared(&lock);
    return p;
}

// Dragging runs on the UI thread. After a drop the panel stays put until the
// locate thread has measured again with the new offset, so it never jumps back.
// Timer 2 animates a hop; timer 3 squashes the body while a press charges.
static BOOL pressed, dragging, hopping;
static LONG grabX, grabLeft, hopLeft, hopTop;
static int hopDpi, squashed;
static ULONGLONG pressTick, hopStart;
static SpringHop hop;
static Box hopInput;

static int physical(double logical, int dpi) {
    double v = logical * dpi / 96;
    return (int)(v < 0 ? v - 0.5 : v + 0.5);
}

static void redraw(LONG left, LONG top, int squash) {
    RECT r;
    if (!GetWindowRect(panel, &r)) return;
    if (r.left == left && r.top == top && squash == squashed) return;
    squashed = squash;
    draw((Box){left, top, left + r.right - r.left, top + r.bottom - r.top}, squash);
}

static void endPress(void) {
    KillTimer(panel, 3);
    pressed = dragging = FALSE;
    if (GetCapture() == panel) ReleaseCapture();
    RECT r;
    if (squashed && GetWindowRect(panel, &r)) redraw(r.left, r.top, 0);
}

// Interrupting a hop returns to where it started and saves nothing.
static void cancelHop(void) {
    if (!hopping) return;
    KillTimer(panel, 2);
    hopping = FALSE;
    redraw(hopLeft, hopTop, 0);
}

static void beginDrag(void) {
    RECT r;
    POINT c;
    if (!snapshot().seen || !GetWindowRect(panel, &r) || !GetCursorPos(&c)) return;
    pressed = TRUE;
    grabX = c.x;
    grabLeft = r.left;
    pressTick = GetTickCount64();
    SetCapture(panel);
    SetTimer(panel, 3, 33, NULL);
}

static void dragTo(BOOL done) {
    Placement p = snapshot();
    POINT c = {grabX, 0};
    RECT r;
    GetCursorPos(&c);
    if (!p.seen || !GetWindowRect(panel, &r)) { endPress(); return; }
    int x = dragLeft(p.input, grabLeft + c.x - grabX, p.dpi);
    SetWindowPos(panel, NULL, x, r.top, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    if (!done) return;
    endPress();
    LONG value = dragOffset(p.input, x, p.dpi);
    InterlockedExchange(&offset, value);
    printf("%ld\n", (long)value);
    fflush(stdout);
}

static int pressDpi(void) {
    int dpi = snapshot().dpi;
    return dpi ? dpi : 96;
}

// Movement of 3pt within the first 300 ms is a drag. After that the press is
// charging, and movement only picks the launch direction.
static void moveDrag(void) {
    POINT c;
    if (!pressed || !GetCursorPos(&c)) return;
    double dx = (c.x - grabX) * 96.0 / pressDpi();
    if (!dragging && springDrag((double)(GetTickCount64() - pressTick), dx)) {
        dragging = TRUE;
        KillTimer(panel, 3);
        RECT r;
        if (squashed && GetWindowRect(panel, &r)) redraw(r.left, r.top, 0);
    }
    if (dragging) dragTo(FALSE);
}

static void stepCharge(void) {
    RECT r;
    ULONGLONG ms = GetTickCount64() - pressTick;
    if (!pressed || dragging || !GetWindowRect(panel, &r)) { KillTimer(panel, 3); return; }
    redraw(r.left, r.top, physical(springSquash((double)ms), pressDpi()));
    if (ms >= SPRING_FULL) KillTimer(panel, 3);
}

// A short press hops in place; a charged one springs toward the roomier side.
static void launch(void) {
    POINT c;
    RECT r;
    Placement p = snapshot();
    double held = (double)(GetTickCount64() - pressTick);
    LONG dx = GetCursorPos(&c) ? c.x - grabX : 0;
    endPress();
    if (!p.seen || !GetWindowRect(panel, &r)) return;
    hopDpi = p.dpi ? p.dpi : 96;
    hopLeft = r.left;
    hopTop = r.top;
    hopInput = p.input;
    Box frame = {r.left, r.top, r.right, r.bottom};
    hop = panelHop(p.space, frame, p.window.top, hopDpi, held, dx);
    hopStart = GetTickCount64();
    hopping = TRUE;
    SetTimer(panel, 2, 15, NULL);
}

static void stepHop(void) {
    SpringFrame f = springFrame(hop, (double)(GetTickCount64() - hopStart));
    LONG x = hopLeft + physical(f.dx, hopDpi);
    redraw(x, hopTop - physical(f.lift, hopDpi), physical(f.squash, hopDpi));
    if (!f.done) return;
    KillTimer(panel, 2);
    hopping = FALSE;
    if (x == hopLeft) return;
    // Landing somewhere new is saved exactly like a drop.
    LONG value = dragOffset(hopInput, x, hopDpi);
    InterlockedExchange(&offset, value);
    printf("%ld\n", (long)value);
    fflush(stdout);
}

static void refresh(void) {
    Placement p = snapshot();
    RECT bounds;
    BOOL showing = IsWindowVisible(panel);
    if (!p.seen || !keep(p.owner == GetForegroundWindow(), p.seen, GetTickCount64()) ||
        IsIconic(p.owner) || !GetWindowRect(p.owner, &bounds) || !EqualRect(&bounds, &p.window)) {
        if (hopping) { KillTimer(panel, 2); hopping = FALSE; }
        if (pressed) endPress();
        squashed = 0;
        if (showing) ShowWindow(panel, SW_HIDE);
        return;
    }
    if (pressed || hopping) return;
    if (p.offset != InterlockedCompareExchange(&offset, 0, 0)) return;
    Box box = p.frame;
    if (!showing || !GetWindowRect(panel, &bounds) || bounds.left != box.left || bounds.top != box.top ||
        bounds.right != box.right || bounds.bottom != box.bottom) {
        squashed = 0;
        if (!draw(box, 0)) { ShowWindow(panel, SW_HIDE); return; }
        if (!showing) ShowWindow(panel, SW_SHOWNOACTIVATE);
    }
}

static LRESULT CALLBACK proc(HWND window, UINT msg, WPARAM w, LPARAM l) {
    switch (msg) {
        // Layered per-pixel alpha already lets clicks through the transparent gaps.
        case WM_NCHITTEST: return HTCLIENT;
        case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
        case WM_LBUTTONDOWN: cancelHop(); beginDrag(); return 0;
        case WM_MOUSEMOVE: moveDrag(); return 0;
        case WM_LBUTTONUP:
            if (dragging) dragTo(TRUE);
            else if (pressed) launch();
            return 0;
        // Losing capture mid-press (another window, a prompt) never launches a hop.
        case WM_CAPTURECHANGED:
            if ((HWND)l == panel) return 0;
            if (dragging) dragTo(TRUE);
            else if (pressed) endPress();
            return 0;
        case WM_TIMER:
            if (w == 2) { if (hopping) stepHop(); }
            else if (w == 3) stepCharge();
            else refresh();
            return 0;
        case WM_DESTROY: PostQuitMessage(0); return 0;
        default: return DefWindowProcW(window, msg, w, l);
    }
}

static BOOL setOffset(const char *value) {
    char *end;
    long x = strtol(value, &end, 10);
    if (end == value || (*end && *end != '\n') || x < -4096 || x > 4096) return FALSE;
    InterlockedExchange(&offset, x);
    return TRUE;
}

static DWORD WINAPI settings(void *unused) {
    (void)unused;
    char line[32];
    while (fgets(line, sizeof(line), stdin)) setOffset(line);
    PostMessageW(panel, WM_CLOSE, 0, 0);
    return 0;
}

// --offset N [--app Editor.exe]: the extension names the program it runs in.
static BOOL setHost(const char *name) {
    size_t len = strlen(name);
    if (len < 5 || len > 128 || _stricmp(name + len - 4, ".exe") || strpbrk(name, "\\/:*?\"<>|")) return FALSE;
    return MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, name, -1, hostExe, ARRAYSIZE(hostExe)) > 0;
}

int main(int argc, char **argv) {
    if ((argc != 3 && argc != 5) || strcmp(argv[1], "--offset") || !setOffset(argv[2])) return 64;
    if (argc == 5 && (strcmp(argv[3], "--app") || !setHost(argv[4]))) return 64;
    char art[4097];
    if (GetEnvironmentVariableA("PIXEL_PERCH_SPRITE", art, sizeof(art)) == 4096)
        custom = readCompanion(art, companion);
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    WNDCLASSW wc = {.lpfnWndProc = proc, .hInstance = GetModuleHandleW(NULL), .lpszClassName = L"OctoAnchor"};
    if (!RegisterClassW(&wc)) return 1;
    DWORD flags = WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST;
    panel = CreateWindowExW(flags, wc.lpszClassName, L"", WS_POPUP, 0, 0, 1, 1, NULL, NULL, wc.hInstance, NULL);
    if (!panel || !SetTimer(panel, 1, 50, NULL)) return 1;
    HANDLE input = CreateThread(NULL, 0, settings, NULL, 0, NULL);
    HANDLE locateThread = CreateThread(NULL, 0, locateLoop, NULL, 0, NULL);
    if (!input || !locateThread) return 1;
    CloseHandle(input);
    CloseHandle(locateThread);
    MSG message;
    while (GetMessageW(&message, NULL, 0, 0) > 0) DispatchMessageW(&message);
    return 0;
}

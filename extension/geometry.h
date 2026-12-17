#pragma once
#include <stdlib.h>
#include <stdint.h>
#include <wchar.h>
#include "spring.h"

typedef struct { int left, top, right, bottom; } Box;

static int px(int points, int dpi) {
    return (points * dpi + (points < 0 ? -48 : 48)) / 96;
}

static int keep(int sameWindow, uint64_t last, uint64_t now) {
    return sameWindow && now - last < 650;
}

static int token(const wchar_t *classes, const wchar_t *name) {
    if (!classes) return 0;
    size_t len = wcslen(name);
    for (const wchar_t *p = classes; (p = wcsstr(p, name)); p += len) {
        if ((p == classes || p[-1] == L' ') && (!p[len] || p[len] == L' ')) return 1;
    }
    return 0;
}

static int tokenPrefix(const wchar_t *classes, const wchar_t *prefix) {
    if (!classes) return 0;
    size_t len = wcslen(prefix);
    for (const wchar_t *p = classes; *p;) {
        while (*p == L' ') ++p;
        if (!*p) break;
        const wchar_t *end = p;
        while (*end && *end != L' ') ++end;
        if ((size_t)(end - p) >= len && wcsncmp(p, prefix, len) == 0) return 1;
        p = end;
    }
    return 0;
}

// Match entire DOM class tokens, not labels, field values or other user content.
static int coversComposer(const wchar_t *classes) {
    return token(classes, L"group/questionnaire") || token(classes, L"group/questionnaire-choice") ||
        token(classes, L"group/questionnaire-input") || token(classes, L"group/drawer-popup") ||
        (token(classes, L"!size-full") && (token(classes, L"cursor-grab") || token(classes, L"!inset-0"))) ||
        (token(classes, L"fixed") && token(classes, L"inset-0") && token(classes, L"z-50") &&
         token(classes, L"min-h-dvh") && token(classes, L"ease-drawer")) ||
        // VS Code menus, pickers, completion lists, modal dialogs and notification toasts.
        token(classes, L"context-view") || token(classes, L"quick-input-widget") || token(classes, L"suggest-widget") ||
        token(classes, L"monaco-dialog-modal-block") || token(classes, L"notification-toast");
}

// VS Code Chat: .interactive-input-part holds the stacked input surface and
// .chat-input-container is the bordered box around the Monaco text area.
static int chatBox(const wchar_t *classes) { return token(classes, L"chat-input-container"); }
static int chatHost(const wchar_t *classes) { return token(classes, L"interactive-input-part"); }
static int chatEditor(const wchar_t *classes) {
    return token(classes, L"native-edit-context") || token(classes, L"inputarea");
}

// Stacked widgets (notices, to-do lists, attachments) sit flush on top of the chat box.
// Raise the box top across each layer that touches it and covers at least half its width.
static int stackTop(Box box, const Box *layers, int count) {
    int top = box.top;
    for (int pass = 0; pass < 4; ++pass) {
        int next = top;
        for (int i = 0; i < count; ++i) {
            Box l = layers[i];
            int overlap = (l.right < box.right ? l.right : box.right) - (l.left > box.left ? l.left : box.left);
            if (l.bottom > l.top && 2 * overlap >= box.right - box.left && l.top < top - 1 &&
                abs(l.bottom - top) <= 2 && l.top < next) next = l.top;
        }
        if (next == top) break;
        top = next;
    }
    return top;
}

// Hit tests must stay in the actual editor even when stacked widgets raise the ledge.
static int composerProbeY(Box input, int dpi) {
    return input.top + px(16, dpi);
}

enum Reading { MISSED, UNAVAILABLE, COVERED, FOUND };

static int retainAnchor(enum Reading state, uint64_t last, uint64_t now) {
    return state == MISSED && keep(last != 0, last, now);
}

// Windows hit tests see our own layered window. Sample the adjacent part of the ledge.
static int edgeProbeX(Box box, Box panelBox, int dpi) {
    int middle = (box.left + box.right) / 2;
    if (middle < panelBox.left || middle >= panelBox.right) return middle;
    return panelBox.left - box.left > box.right - panelBox.right ?
        panelBox.left - px(4, dpi) : panelBox.right + px(4, dpi);
}

// A horizontal drag stays inside the input's padded top edge.
static int dragLeft(Box box, int left, int dpi) {
    int w = px(42, dpi), edge = px(16, dpi);
    if (left > box.right - edge - w) left = box.right - edge - w;
    if (left < box.left + edge) left = box.left + edge;
    return left;
}

// Inverse of place(): the offset (logical points) that puts the panel at `left`.
static int dragOffset(Box box, int left, int dpi) {
    int d = (left - box.left - (box.right - box.left - px(42, dpi) + 1) / 2) * 96;
    int v = (d + (d < 0 ? -dpi : dpi) / 2) / dpi;
    return v < -4096 ? -4096 : v > 4096 ? 4096 : v;
}

// Search rows: near the bottom for an open chat, the middle band for the new-chat page.
#define SEED_ROWS 10
static int seedY(Box win, int row, int dpi) {
    static const int bottom[] = {105, 75, 144, 180, 60}, percent[] = {56, 62, 50, 70, 42};
    if (row < 5) return win.bottom - px(bottom[row], dpi);
    return win.top + (win.bottom - win.top) * percent[row - 5] / 100;
}

// Comate's own new-chat mascot (aria-hidden, so absent from UI Automation).
static Box mascotBox(Box box, int dpi) {
    return (Box){box.right + px(12, dpi) - px(124, dpi), box.top - px(87, dpi), box.right + px(12, dpi), box.top + px(37, dpi)};
}

// Keep the whole flight inside the same free stretch as the resting panel.
typedef struct { int left, right; } Runway;
static Runway runway(Box box, Box frame, const Box *blocks, int count, int dpi) {
    int w = px(42, dpi), edge = px(16, dpi), pad = px(8, dpi);
    Runway span = {box.left + edge, box.right - edge - w};
    for (int i = 0; i < count; ++i) {
        Box b = blocks[i];
        if (b.top >= box.top || b.bottom <= box.top - px(38, dpi) ||
            b.left >= box.right - edge || b.right <= box.left + edge) continue;
        if (b.right <= frame.left && b.right + pad > span.left) span.left = b.right + pad;
        if (b.left >= frame.right && b.left - pad - w < span.right) span.right = b.left - pad - w;
    }
    return span;
}

static SpringHop panelHop(Runway space, Box frame, int top, int dpi, double held, int dx) {
    double unit = 96.0 / dpi;
    return springHop(held, dx * unit, (frame.left - space.left) * unit,
                     (space.right - frame.left) * unit, (frame.top - top) * unit);
}

static int place(Box box, Box win, const Box *blocks, int count, int dpi, int offset, Box *out) {
    int w = px(42, dpi), h = px(30, dpi), pad = px(8, dpi), edge = px(16, dpi);
    if (box.right - box.left < px(128, dpi) || box.bottom - box.top < px(38, dpi) ||
        box.left < win.left || box.right > win.right || box.top - h < win.top || box.bottom > win.bottom) return 0;
    int left = box.left + edge, right = box.right - edge - w;
    int target = box.left + (box.right - box.left - w + 1) / 2 + px(offset, dpi);
    if (target < left) target = left;
    if (target > right) target = right;
    // The nearest free spot is either the target or flush with a padded obstacle.
    int best = -1;
    for (int i = -1; i < count * 2; ++i) {
        int x = target;
        if (i >= 0) x = i % 2 ? blocks[i / 2].right + pad : blocks[i / 2].left - pad - w;
        if (x < left || x > right || (best >= 0 && abs(x - target) >= best)) continue;
        int j;
        for (j = 0; j < count; ++j) {
            Box b = blocks[j];
            if (b.top < box.top && b.bottom > box.top - px(38, dpi) && b.left < box.right - edge &&
                b.right > left && b.left - pad < x + w && b.right + pad > x) break;
        }
        if (j == count) {
            best = abs(x - target);
            *out = (Box){x, box.top - h, x + w, box.top};
        }
    }
    return best >= 0;
}

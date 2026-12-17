#pragma once
#include <stdint.h>
#include <string.h>

// UpdateLayeredWindow expects premultiplied ARGB, not the game's straight RGBA.
static int readCompanion(const char *art, uint32_t *pixels) {
    if (strlen(art) != 4096) return 0;
    int visible = 0;
    for (int i = 0; i < 1024; i++) {
        uint32_t c[4];
        for (int j = 0; j < 4; j++) {
            char b = *art++;
            if (b >= '0' && b <= '9') c[j] = b - '0';
            else if (b >= 'a' && b <= 'f') c[j] = b - 'a' + 10;
            else return 0;
        }
        uint32_t a = c[3] * 17;
        pixels[i] = (a << 24) | (c[0]*a/15 << 16) | (c[1]*a/15 << 8) | (c[2]*a/15);
        if (a) visible = 1;
    }
    return visible;
}

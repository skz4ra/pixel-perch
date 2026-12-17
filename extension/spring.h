#pragma once

// Both native helpers use milliseconds and logical pixels. Scale only at the window boundary.
enum { SPRING_HOLD = 300, SPRING_FULL = 1100 };
typedef struct { double distance, height, flight; } SpringHop;
typedef struct { double dx, lift, squash; int done; } SpringFrame;

static inline int springDrag(double ms, double dx) {
    return ms < SPRING_HOLD && (dx <= -3 || dx >= 3);
}

static inline double springPower(double ms) {
    if (ms <= SPRING_HOLD) return 0;
    if (ms >= SPRING_FULL) return 1;
    return (ms - SPRING_HOLD) / (SPRING_FULL - SPRING_HOLD);
}

static inline double springSquash(double ms) {
    return ms < SPRING_HOLD ? 0 : 3 + 9 * springPower(ms);
}

static inline SpringHop springHop(double ms, double dx, double left, double right, double ceiling) {
    SpringHop hop = {0, 14, 360};
    if (ms >= SPRING_HOLD) {
        double power = springPower(ms);
        double reach = 56 + 168 * power;
        int goLeft = dx <= -3 || (dx < 3 && left > right);
        hop.distance = goLeft ? -(reach < left ? reach : left) : (reach < right ? reach : right);
        hop.height = 32 + 40 * power;
        hop.flight = 420 + 200 * power;
    }
    if (hop.height > ceiling) hop.height = ceiling;
    return hop;
}

static inline SpringFrame springFrame(SpringHop hop, double ms) {
    if (ms < hop.flight) {
        double t = ms > 0 ? ms / hop.flight : 0;
        return (SpringFrame){hop.distance * t, 4 * hop.height * t * (1 - t), 0, 0};
    }
    // Absorb the impact at the new position with a brief squash and release.
    if (hop.flight > 360 && ms < hop.flight + 120) {
        double t = (ms - hop.flight) / 120;
        return (SpringFrame){hop.distance, 0, 24 * t * (1 - t), 0};
    }
    return (SpringFrame){hop.distance, 0, 0, 1};
}

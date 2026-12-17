import Cocoa

// From the supplied image: each run is 7 pixels wide and each band is 17 high.
// The two black eye slots are opaque; only the exterior is transparent.
enum Octopus {
    static let rows = [
        "..ooooooooooooo..",
        "..oo#ooooooo#oo..",
        "ooooooooooooooooo",
        "..ooooooooooooo..",
        "..o.o.......o.o.."
    ]
    static let sourceSize = CGSize(width: 119, height: 85)
    static let size = CGSize(width: 42, height: 30)
    static let ink: [Character: NSColor] = [
        "o": NSColor(srgbRed: 215.0 / 255, green: 119.0 / 255, blue: 87.0 / 255, alpha: 1),
        "#": .black
    ]

    static func draw(in bounds: CGRect, scale: CGFloat = 1) {
        let step = bounds.width / CGFloat(rows[0].count)
        let height = bounds.height / CGFloat(rows.count)
        func edge(_ x: Int) -> CGFloat { (CGFloat(x) * step * scale).rounded() / scale }
        for (i, row) in rows.enumerated() {
            for (x, symbol) in row.enumerated() {
                guard let color = ink[symbol] else { continue }
                color.setFill()
                CGRect(x: bounds.minX + edge(x), y: bounds.maxY - CGFloat(i + 1) * height,
                       width: edge(x + 1) - edge(x), height: height).fill()
            }
        }
    }
}

// The web game exports top-down, square RGBA4444 sprites, feet on the last row.
struct Companion {
    let colors: [NSColor?]

    init?(_ pixels: String) {
        let bytes = Array(pixels.utf8)
        guard bytes.count == 4096 else { return nil }
        var result: [NSColor?] = []
        for i in stride(from: 0, to: bytes.count, by: 4) {
            var c: [CGFloat] = []
            for byte in bytes[i..<i+4] {
                guard (48...57).contains(byte) || (97...102).contains(byte) else { return nil }
                c.append(CGFloat(byte <= 57 ? byte - 48 : byte - 87) / 15)
            }
            result.append(c[3] == 0 ? nil : NSColor(srgbRed: c[0], green: c[1], blue: c[2], alpha: c[3]))
        }
        guard result.contains(where: { $0 != nil }) else { return nil }
        colors = result
    }

    // `side` is the unsquashed size, so a charging press flattens the pet without narrowing it.
    func draw(in bounds: CGRect, scale: CGFloat, side: CGFloat? = nil) {
        let side = side ?? bounds.height
        let height = max(1, Int((bounds.height * scale).rounded()))
        let width = max(1, Int((side * scale).rounded()))
        let left = bounds.midX - side / 2
        for y in 0..<height {
            let row = min(31, ((2 * y + 1) * 16 / height)) * 32
            for x in 0..<width {
                guard let color = colors[row + min(31, (2 * x + 1) * 16 / width)] else { continue }
                color.setFill()
                CGRect(x: left + CGFloat(x) / scale, y: bounds.maxY - CGFloat(y + 1) / scale,
                       width: 1 / scale, height: 1 / scale).fill()
            }
        }
    }
}

final class OctopusView: NSView {
    private let pet = ProcessInfo.processInfo.environment["PIXEL_PERCH_SPRITE"].flatMap(Companion.init)
    var onDrag: ((CGFloat) -> Void)?
    var onDrop: ((CGFloat) -> Void)?
    var onPress: (() -> Void)?
    var onJump: ((Double, CGFloat) -> Void)?
    // Tests can provide a monotonic clock without sleeping.
    var clock: () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }
    // Screen x remains stable as the panel moves under the cursor.
    var pointer: (NSEvent) -> CGFloat = { _ in NSEvent.mouseLocation.x }
    private var start: (x: CGFloat, eventTime: TimeInterval, clockTime: TimeInterval)?
    private var dragging = false
    private var charge: Timer?
    var squash: CGFloat = 0 {
        didSet { if squash != oldValue { needsDisplay = true } }
    }
    var chargeProgress: CGFloat {
        guard let start else { return 0 }
        return CGFloat(springPower((clock() - start.clockTime) * 1000))
    }

    func cancelPress() {
        charge?.invalidate()
        charge = nil
        start = nil
        dragging = false
        squash = 0
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    private func eventTime(_ event: NSEvent) -> TimeInterval {
        event.timestamp > 0 ? event.timestamp : clock()
    }

    override func mouseDown(with event: NSEvent) {
        cancelPress()
        onPress?()
        start = (pointer(event), eventTime(event), clock())
        let timer = Timer(timeInterval: 1.0 / 30, repeats: true) { [weak self] timer in
            guard let self, let start = self.start else { timer.invalidate(); return }
            let ms = ((self.clock() - start.clockTime) * 1000).rounded()
            self.squash = springSquash(ms).rounded()
            if ms >= Double(SPRING_FULL) { timer.invalidate() }
        }
        charge = timer
        RunLoop.main.add(timer, forMode: .common)
    }

    private func track(_ event: NSEvent, released: Bool) {
        guard let start else { return }
        let dx = pointer(event) - start.x
        let ms = max(0, ((eventTime(event) - start.eventTime) * 1000).rounded())
        if !dragging && springDrag(ms, dx) != 0 {
            dragging = true
            charge?.invalidate()
            squash = 0
        }
        if dragging { onDrag?(dx) }
        guard released else { return }
        let wasDragging = dragging
        cancelPress()
        if wasDragging { onDrop?(dx) } else { onJump?(ms, dx) }
    }

    override func mouseDragged(with event: NSEvent) { track(event, released: false) }
    override func mouseUp(with event: NSEvent) { track(event, released: true) }

    override func draw(_ dirtyRect: NSRect) {
        NSGraphicsContext.current?.shouldAntialias = false
        NSGraphicsContext.current?.cgContext.clear(bounds)
        let scale = window?.backingScaleFactor ?? 1
        var body = bounds
        body.size.height = max(1, body.height - squash)
        if let pet { pet.draw(in: body, scale: scale, side: bounds.height) }
        else { Octopus.draw(in: body, scale: scale) }
    }
}

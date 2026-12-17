import Cocoa
import ApplicationServices

// Accessibility positions are in points, with y increasing downward from the primary display.
struct Perch: Equatable {
    let box: CGRect
    let ledge: CGRect
    let inputProbe: CGPoint

    static func probe(in input: CGRect) -> CGPoint {
        CGPoint(x: input.midX, y: input.minY + 16)
    }
    private let runway: ClosedRange<CGFloat>
    private let ceiling: CGFloat
    static let height = Octopus.size.height
    static let minimum = Octopus.size.width

    init?(box: CGRect, window: CGRect, obstacles: [CGRect], offset: CGFloat = 0, input: CGRect? = nil) {
        // The top of a notice is a good ledge but not a hit target for .chat-input-container.
        inputProbe = Self.probe(in: input ?? box)
        guard box.width >= 128, box.height >= 38, window.insetBy(dx: -1, dy: -1).contains(box),
              box.minY >= window.minY + Self.height else { return nil }
        let lip = CGRect(x: box.minX + 16, y: box.minY - 38, width: box.width - 32, height: 38)
        var gaps = [lip]
        for block in obstacles where !block.isEmpty && block.intersects(lip) {
            let pad = block.insetBy(dx: -8, dy: 0)
            gaps = gaps.flatMap { g -> [CGRect] in
                guard g.intersects(pad) else { return [g] }
                var parts: [CGRect] = []
                if g.minX < pad.minX { parts.append(CGRect(x: g.minX, y: g.minY, width: pad.minX - g.minX, height: g.height)) }
                if g.maxX > pad.maxX { parts.append(CGRect(x: pad.maxX, y: g.minY, width: g.maxX - pad.maxX, height: g.height)) }
                return parts
            }
        }
        let target = (box.midX - Self.minimum / 2 + offset).rounded()
        let positions = gaps.compactMap { g -> (x: CGFloat, range: ClosedRange<CGFloat>)? in
            let left = ceil(g.minX), right = floor(g.maxX) - Self.minimum
            return left <= right ? (min(max(left, target), right), left...right) : nil
        }
        guard let spot = positions.min(by: { abs($0.x - target) < abs($1.x - target) }) else { return nil }
        self.box = box
        ledge = CGRect(origin: CGPoint(x: spot.x, y: box.minY - Self.height), size: Octopus.size)
        runway = spot.range
        ceiling = floor(ledge.minY - window.minY)
    }

    func jump(held: Double, dx: CGFloat) -> SpringHop {
        springHop(held, dx, ledge.minX - runway.lowerBound, runway.upperBound - ledge.minX, ceiling)
    }

    // Comate's own new-chat mascot: 7.75rem square, 0.75rem past the input's right edge,
    // its bottom 2.3125rem below the input's top. It is aria-hidden, so AX never reports it.
    static func mascot(beside box: CGRect) -> CGRect {
        CGRect(x: box.maxX + 12 - 124, y: box.minY - 87, width: 124, height: 124)
    }

    // A drag keeps to the input's top edge; returns the panel x and the matching offset.
    func dragged(by dx: CGFloat, from x: CGFloat) -> (x: CGFloat, offset: Int) {
        let x = min(max(x + dx, box.minX + 16), box.maxX - 16 - ledge.width).rounded()
        return (x, max(-4096, min(4096, Int((x + ledge.width / 2 - box.midX).rounded()))))
    }

    func panelFrame(primaryTop: CGFloat) -> CGRect {
        CGRect(x: ledge.minX, y: primaryTop - ledge.maxY, width: ledge.width, height: ledge.height)
    }
}

private func element(_ value: AnyObject?) -> AXUIElement? {
    guard let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! AXUIElement)
}

private func attributes(_ item: AXUIElement, _ keys: [String]) -> [AnyObject]? {
    var values: CFArray?
    let code = AXUIElementCopyMultipleAttributeValues(item, keys as CFArray, [], &values)
    guard code == .success, let result = values as? [AnyObject], result.count == keys.count else { return nil }
    return result
}

private func rectangle(_ attrs: [AnyObject]) -> CGRect? {
    guard CFGetTypeID(attrs[0]) == AXValueGetTypeID(), CFGetTypeID(attrs[1]) == AXValueGetTypeID() else { return nil }
    var p = CGPoint.zero, s = CGSize.zero
    guard AXValueGetValue(attrs[0] as! AXValue, .cgPoint, &p), AXValueGetValue(attrs[1] as! AXValue, .cgSize, &s) else { return nil }
    return CGRect(origin: p, size: s)
}

// Keep a good reading only across brief AX rebuilds in the same unmoved window.
struct AnchorHold {
    private var last: Perch?
    private var seen: TimeInterval = 0

    mutating func resolve(_ current: Perch?, at now: TimeInterval, covered: Bool = false) -> Perch? {
        if covered { last = nil; return nil }
        if let current { last = current; seen = now }
        if now - seen >= 0.65 { last = nil }
        return last
    }
}

// Inspect only the host editor's window, hit-test paths and the composer's own toolbar.
// Never request text, titles, document URLs, selections, screenshots or keyboard events.
// Two composers are known: iDev's Ducc input, and the Chat input in VS Code.
final class ComposerLocator {
    // The app hosting the extension; iDev unless the extension names another one.
    static var bundleID = "com.baidu.comate.x"
    private let root: AXUIElement
    private struct Composer { let border, host: AXUIElement }
    // Cache the search point, not the AX nodes beneath a possible foreground drawer.
    private var probe: CGPoint?
    private var owner: AXUIElement?
    private var windowFrame = CGRect.zero
    private var hold = AnchorHold()
    private var phase = 0
    private let bounds = ["AXPosition", "AXSize"]
    private let controls: Set<String> = ["AXButton", "AXPopUpButton", "AXMenuButton", "AXCheckBox", "AXComboBox", "AXLink", "AXRadioButton", "AXTextField", "AXTabGroup"]

    private var requested: TimeInterval = 0

    // Coarse search seeds only. An open chat keeps the input near the bottom; the new-chat
    // page centers it. Every tick probes the middle column at all rows, then one full row.
    static func seeds(in win: CGRect, phase: Int) -> [CGPoint] {
        let rows = [105, 75, 144, 180, 60].map { win.maxY - $0 } + [0.56, 0.62, 0.5, 0.7, 0.42].map { win.minY + win.height * $0 }
        let row = rows[phase % rows.count]
        return rows.map { CGPoint(x: win.midX, y: $0) } +
            [0.56, 0.84, 0.18, 0.38, 0.91, 0.09, 0.7].map { CGPoint(x: win.minX + win.width * $0, y: row) }
    }

    init(pid: pid_t) {
        root = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(root, 0.15)
        requestTree()
    }

    // A freshly started iDev exposes no web content until an assistive app asks.
    // AXManualAccessibility is Electron's switch for that; it lasts until iDev quits.
    private func requestTree() {
        requested = ProcessInfo.processInfo.systemUptime
        AXUIElementSetAttributeValue(root, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }

    private func blockers(in host: AXUIElement, around box: CGRect) -> [CGRect]? {
        var blocks: [CGRect] = []
        let band = CGRect(x: box.minX, y: box.minY - 38, width: box.width, height: 38)
        var budget = 48
        func collect(_ node: AXUIElement, _ depth: Int) -> Bool {
            guard let kids = attributes(node, ["AXChildren"])?.first as? [AXUIElement] else { return false }
            for child in kids {
                budget -= 1
                guard budget >= 0, let a = attributes(child, bounds + ["AXRole"]), let frame = rectangle(a) else { return false }
                guard !frame.isEmpty, frame.intersection(band).height > 0 else { continue }
                let role = a[2] as? String ?? ""
                if controls.contains(role) || role == "AXStaticText" || role == "AXImage" || depth >= 3 {
                    blocks.append(frame)
                } else if !collect(child, depth + 1) { return false }
            }
            return true
        }
        return collect(host, 0) ? blocks : nil
    }

    static func coversComposer(_ classes: Set<String>) -> Bool {
        !classes.isDisjoint(with: ["group/questionnaire", "group/questionnaire-choice", "group/questionnaire-input", "group/drawer-popup"]) ||
        // VS Code menus, pickers, completion lists, modal dialogs and notification toasts.
        !classes.isDisjoint(with: ["context-view", "quick-input-widget", "suggest-widget", "monaco-dialog-modal-block", "notification-toast"]) ||
        (classes.contains("!size-full") && (classes.contains("cursor-grab") || classes.contains("!inset-0"))) ||
        classes.isSuperset(of: ["fixed", "inset-0", "z-50", "min-h-dvh", "ease-drawer"])
    }

    // Code collaboration mode uses the Ducc/Claude Code webview with CSS-module classes
    // such as inputContainer_cKsPxg > messageInputContainer_cKsPxg > messageInput_cKsPxg.
    static func codeComposer(_ classes: Set<String>) -> Bool {
        classes.contains { $0.hasPrefix("inputContainer_") }
    }

    static func codeEditor(_ classes: Set<String>) -> Bool {
        classes.contains { $0.hasPrefix("messageInput_") }
    }

    // VS Code Chat: .interactive-input-part holds the stacked input surface, and
    // .chat-input-container is the bordered box around the Monaco text area.
    static func chatBox(_ classes: Set<String>) -> Bool { classes.contains("chat-input-container") }
    static func chatHost(_ classes: Set<String>) -> Bool { classes.contains("interactive-input-part") }
    static func chatEditor(role: String, _ classes: Set<String>) -> Bool {
        role == "AXTextArea" && !classes.isDisjoint(with: ["native-edit-context", "inputarea"])
    }

    private enum Hit { case missed, covered, composer(Composer) }

    private func hitTest(_ p: CGPoint) -> Hit {
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root, Float(p.x), Float(p.y), &hit) == .success else { return .missed }
        var border: AXUIElement?, chat: AXUIElement?
        for _ in 0..<24 {
            guard let node = hit, let a = attributes(node, ["AXRole", "AXDOMClassList", "AXParent", "AXSubrole"]) else { break }
            let role = a[0] as? String ?? ""
            if role == "AXWebArea" || role == "AXWindow" { break }
            let classes = Set(a[1] as? [String] ?? [])
            if a[3] as? String == "AXApplicationDialog" || Self.coversComposer(classes) { return .covered }
            if Self.codeComposer(classes) { return .composer(Composer(border: node, host: node)) }
            if classes.contains("cursor-text") && classes.contains("border-2") { border = node }
            if classes.contains("mission-composer"), let border { return .composer(Composer(border: border, host: node)) }
            if Self.chatBox(classes) { chat = node }
            if Self.chatHost(classes), let chat { return .composer(Composer(border: chat, host: node)) }
            hit = element(a[2])
        }
        return .missed
    }

    private enum Reading { case missed, unavailable, found(Perch) }

    private func hasEditor(in node: AXUIElement, depth: Int = 0, budget: inout Int,
                           matching editor: (String, Set<String>) -> Bool) -> Bool {
        guard depth <= 4, budget > 0,
              let children = attributes(node, ["AXChildren"])?.first as? [AXUIElement] else { return false }
        for child in children {
            budget -= 1
            if budget < 0 { return false }
            if let a = attributes(child, ["AXRole", "AXDOMClassList"]) {
                if editor(a[0] as? String ?? "", Set(a[1] as? [String] ?? [])) { return true }
                if hasEditor(in: child, depth: depth + 1, budget: &budget, matching: editor) { return true }
            }
        }
        return false
    }

    // VS Code stacks notices, to-do lists and attachments on top of the chat input box.
    // The pet sits on the top of that stack, not on the box beneath it.
    private func stackTop(of box: CGRect, in host: AXUIElement) -> CGRect {
        guard let kids = attributes(host, ["AXChildren"])?.first as? [AXUIElement] else { return box }
        var layers: [CGRect] = []
        for child in kids.prefix(16) {
            guard let a = attributes(child, bounds + ["AXDOMClassList"]), let frame = rectangle(a) else { continue }
            let classes = Set(a[2] as? [String] ?? [])
            if frame.height < 1 || classes.contains("hidden") || classes.contains("chat-pet-overlay") { continue }
            if frame.intersection(box).width >= box.width / 2 { layers.append(frame) }
        }
        var top = box
        for _ in 0..<4 {
            guard let layer = layers.first(where: { $0.minY < top.minY - 1 && abs($0.maxY - top.minY) <= 2 }) else { break }
            top = CGRect(x: box.minX, y: layer.minY, width: box.width, height: box.maxY - layer.minY)
        }
        return top
    }

    private func read(_ c: Composer, in window: AXUIElement, at point: CGPoint, offset: CGFloat) -> Reading {
        let fields = bounds + ["AXWindow", "AXHidden", "AXDOMClassList"]
        guard let b = attributes(c.border, fields + ["AXChildren"]), let h = attributes(c.host, fields),
              let source = element(b[2]), let hostWindow = element(h[2]), let frame = rectangle(b),
              let container = rectangle(h) else { return .missed }
        guard CFEqual(source, window), CFEqual(hostWindow, window), b[3] as? Bool != true, h[3] as? Bool != true,
              !frame.isEmpty, !container.isEmpty else { return .unavailable }
        let bClasses = Set(b[4] as? [String] ?? [])
        let hClasses = Set(h[4] as? [String] ?? [])
        let code = Self.codeComposer(bClasses)
        let chat = Self.chatBox(bClasses) && Self.chatHost(hClasses)
        let editor: Bool
        var box = frame
        if code {
            var budget = 64
            editor = Self.codeComposer(hClasses) && hasEditor(in: c.border, budget: &budget) { Self.codeEditor($1) }
        } else if chat {
            var budget = 64
            editor = hasEditor(in: c.border, budget: &budget, matching: Self.chatEditor)
            if editor { box = stackTop(of: box, in: c.host) }
        } else {
            editor = bClasses.contains("cursor-text") && bClasses.contains("border-2") &&
                hClasses.contains("mission-composer") &&
                ((b[5] as? [AXUIElement])?.contains(where: { child in
                    guard let meta = attributes(child, ["AXRole", "AXDOMClassList"]) else { return false }
                    return meta[0] as? String == "AXTextArea" && (meta[1] as? [String] ?? []).contains("ProseMirror")
                }) ?? false)
        }
        guard editor, container.intersects(box), box.contains(point),
              let controls = blockers(in: c.host, around: box) else { return .missed }
        let home = !code && !chat && hClasses.contains("is-home")
        guard let anchor = Perch(box: box, window: windowFrame, obstacles: home ? controls + [Perch.mascot(beside: box)] : controls,
                                 offset: offset, input: frame) else { return .unavailable }
        return .found(anchor)
    }

    private func focusedAnchor(in window: AXUIElement, offset: CGFloat) -> Perch? {
        guard let raw = attributes(root, ["AXFocusedUIElement"])?.first, let start = element(raw) else { return nil }
        var node: AXUIElement? = start
        var border: AXUIElement?, chat: AXUIElement?
        for _ in 0..<24 {
            guard let current = node, let a = attributes(current, ["AXRole", "AXDOMClassList", "AXParent"]) else { break }
            let role = a[0] as? String ?? ""
            if role == "AXWebArea" || role == "AXWindow" { break }
            let classes = Set(a[1] as? [String] ?? [])
            if Self.codeComposer(classes) {
                guard let b = attributes(current, bounds), let box = rectangle(b) else { return nil }
                let point = Perch.probe(in: box)
                if case .found(let anchor) = read(Composer(border: current, host: current), in: window, at: point, offset: offset) {
                    return anchor
                }
                return nil
            }
            if classes.contains("cursor-text") && classes.contains("border-2") { border = current }
            if Self.chatBox(classes) { chat = current }
            let pair: Composer? = classes.contains("mission-composer") ? border.map { Composer(border: $0, host: current) }
                : Self.chatHost(classes) ? chat.map { Composer(border: $0, host: current) } : nil
            if let pair {
                guard let b = attributes(pair.border, bounds), let box = rectangle(b) else { return nil }
                let point = Perch.probe(in: box)
                if case .found(let anchor) = read(pair, in: window, at: point, offset: offset) {
                    return anchor
                }
                return nil
            }
            node = element(a[2])
        }
        return nil
    }

    func locate(offset: CGFloat = 0) -> Perch? {
        guard let raw = attributes(root, ["AXFocusedWindow"])?.first, let window = element(raw),
              let a = attributes(window, bounds + ["AXMinimized"]), a[2] as? Bool != true,
              let win = rectangle(a), win.width > 160, win.height > 160 else {
            owner = nil; probe = nil; hold = AnchorHold(); return nil
        }
        if owner.map({ CFEqual($0, window) }) != true || windowFrame != win {
            owner = window; windowFrame = win; probe = nil; hold = AnchorHold(); phase = 0
        }
        func covered() -> Perch? {
            // Never re-show a covered editor via a second search seed or the typing grace period.
            hold.resolve(nil, at: ProcessInfo.processInfo.systemUptime, covered: true)
        }
        func show(_ anchor: Perch, at point: CGPoint) -> Perch? {
            let center = anchor.inputProbe
            probe = center
            if point != center, case .covered = hitTest(center) { return covered() }
            // A compact drawer can cover only the ledge, leaving the editor reachable.
            let lip = CGPoint(x: anchor.ledge.midX, y: anchor.ledge.midY)
            if case .covered = hitTest(lip) { return covered() }
            return hold.resolve(anchor, at: ProcessInfo.processInfo.systemUptime)
        }
        func sample(_ point: CGPoint) -> Reading {
            switch hitTest(point) {
            case .covered: return .unavailable
            case .missed: return .missed
            case .composer(let c): return read(c, in: window, at: point, offset: offset)
            }
        }
        // Follow the focused composer first so two Ducc panels in one window
        // (e.g. 代码协同 and iDev Mission) hand the pet to whichever input has focus.
        if let anchor = focusedAnchor(in: window, offset: offset) {
            let center = anchor.inputProbe
            if case .covered = hitTest(center) { return covered() }
            return show(anchor, at: center)
        }
        // Also honor positive hits during rediscovery: a zoomed-out image may leave
        // only the web area visible at the old probe, but cover another search seed.
        var points = probe.map { [$0] } ?? []
        var searching = false
        while true {
            for p in points {
                switch sample(p) {
                case .found(let anchor): return show(anchor, at: p)
                case .unavailable: return covered()
                case .missed: continue
                }
            }
            if searching { break }
            points = Self.seeds(in: win, phase: phase)
            phase += 1
            searching = true
        }
        let result = hold.resolve(nil, at: ProcessInfo.processInfo.systemUptime)
        if result == nil { probe = nil }
        if result == nil && ProcessInfo.processInfo.systemUptime - requested > 5 { requestTree() }
        return result
    }
}

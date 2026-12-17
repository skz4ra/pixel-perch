import Cocoa
import ApplicationServices

func makePanel() -> NSPanel {
    let bounds = CGRect(origin: .zero, size: Octopus.size)
    let panel = NSPanel(contentRect: bounds, styleMask: [.borderless, .nonactivatingPanel],
                        backing: .buffered, defer: false)
    panel.backgroundColor = .clear
    panel.isOpaque = false
    panel.hasShadow = false
    panel.ignoresMouseEvents = false
    panel.isMovable = false
    panel.hidesOnDeactivate = false
    panel.isReleasedWhenClosed = false
    panel.level = .floating
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .transient]
    panel.animationBehavior = .none
    panel.contentView = OctopusView(frame: bounds)
    return panel
}

final class Follower {
    private let panel = makePanel()
    private var target: pid_t?
    private var locator: ComposerLocator?
    var offset: CGFloat = 0
    var onMove: ((Int) -> Void)?
    private var perch: Perch?
    private var grab: CGFloat?
    private var hop: (timer: Timer, base: NSPoint)?

    private var view: OctopusView { panel.contentView as! OctopusView }

    private func jump(held: Double, dx: CGFloat) {
        guard panel.isVisible, let perch else { return }
        let base = panel.frame.origin
        let trajectory = perch.jump(held: held, dx: dx)
        let start = ProcessInfo.processInfo.systemUptime
        let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { [unowned self] timer in
            let frame = springFrame(trajectory, (ProcessInfo.processInfo.systemUptime - start) * 1000)
            let x = base.x + frame.dx.rounded()
            self.panel.setFrameOrigin(NSPoint(x: x, y: base.y + frame.lift.rounded()))
            self.view.squash = frame.squash.rounded()
            guard frame.done != 0 else { return }
            timer.invalidate()
            self.hop = nil
            if x != base.x { self.save(perch.dragged(by: 0, from: x).offset) }
            self.refresh()
        }
        hop = (timer, base)
        RunLoop.main.add(timer, forMode: .common)
    }

    private func save(_ value: Int) {
        offset = CGFloat(value)
        onMove?(value)
    }

    private func cancelHop() {
        guard let hop else { return }
        hop.timer.invalidate()
        panel.setFrameOrigin(hop.base)
        self.hop = nil
    }

    init() {
        view.onPress = { [unowned self] in self.cancelHop() }
        view.onJump = { [unowned self] in self.jump(held: $0, dx: $1) }
        view.onDrag = { [unowned self] dx in
            guard let perch = self.perch else { return }
            let start = self.grab ?? self.panel.frame.minX
            self.grab = start
            self.panel.setFrameOrigin(NSPoint(x: perch.dragged(by: dx, from: start).x, y: self.panel.frame.minY))
        }
        view.onDrop = { [unowned self] dx in
            guard let perch = self.perch, let start = self.grab else { return }
            self.grab = nil
            let value = perch.dragged(by: dx, from: start).offset
            self.offset = CGFloat(value)
            self.onMove?(value)
            self.refresh()
        }
    }

    func refresh() {
        guard let front = NSWorkspace.shared.frontmostApplication,
              front.bundleIdentifier == ComposerLocator.bundleID, !front.isHidden,
              front.isActive, let primary = NSScreen.screens.first else {
            target = nil; locator = nil; hide(); return
        }
        if target != front.processIdentifier {
            target = front.processIdentifier
            locator = ComposerLocator(pid: front.processIdentifier)
        }
        guard let perch = locator?.locate(offset: offset), front.isActive else { hide(); return }
        if grab != nil || hop != nil { return }
        self.perch = perch
        let frame = perch.panelFrame(primaryTop: primary.frame.maxY)
        guard NSScreen.screens.contains(where: { $0.frame.contains(frame) }) else { hide(); return }
        if panel.frame != frame { panel.setFrame(frame, display: true) }
        if !panel.isVisible { panel.orderFrontRegardless() }
    }

    func hide() {
        hop?.timer.invalidate()
        hop = nil
        grab = nil
        view.cancelPress()
        perch = nil
        if panel.isVisible { panel.orderOut(nil) }
    }
}

let options = CommandLine.arguments.dropFirst()
// --probe [--app /path/to/Editor.app] checks the live composer in iDev or another named editor.
if options.first == "--probe" {
    let rest = Array(options.dropFirst())
    if !rest.isEmpty {
        guard rest.count == 2, rest[0] == "--app", rest[1].hasSuffix(".app"),
              let host = Bundle(path: rest[1])?.bundleIdentifier else { exit(64) }
        ComposerLocator.bundleID = host
    }
    exit(probe() ? 0 : 1)
}
if options.first == "--check" {
    let app = NSApplication.shared
    app.setActivationPolicy(.prohibited)
    try selfCheck(png: options.dropFirst().first)
    exit(0)
}
if options.first == "--permission" { exit(AXIsProcessTrusted() ? 0 : 77) }
// --offset N [--app /path/to/Editor.app]: the extension names the app it runs in.
let controlled = (options.count == 2 || options.count == 4) && options.first == "--offset"
let values = Array(options)
guard options.isEmpty || controlled, let initial = Int(controlled ? values[1] : "0"), (-4096...4096).contains(initial) else { exit(64) }
if values.count == 4 {
    guard values[2] == "--app", values[3].hasSuffix(".app"),
          let host = Bundle(path: values[3])?.bundleIdentifier else { exit(64) }
    ComposerLocator.bundleID = host
}
guard AXIsProcessTrusted() else { exit(77) }

let parent = getppid()
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let follower = Follower()
follower.offset = CGFloat(initial)
if controlled {
    // A finished drag goes back to the extension, which saves it as the offset setting.
    follower.onMove = { value in print(value); fflush(stdout) }
    // Only the extension writes to this pipe: one integer per settings change.
    DispatchQueue.global().async {
        while let line = readLine() {
            guard let value = Int(line), (-4096...4096).contains(value) else { continue }
            DispatchQueue.main.async { follower.offset = CGFloat(value) }
        }
        DispatchQueue.main.async { exit(0) }
    }
}
let tick = Timer(timeInterval: 0.2, repeats: true) { _ in
    if getppid() != parent || parent == 1 { exit(0) }
    if !AXIsProcessTrusted() { exit(77) }
    follower.refresh()
}
tick.tolerance = 0.035
RunLoop.main.add(tick, forMode: .common)
app.run()

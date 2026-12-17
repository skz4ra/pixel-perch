import Cocoa
import ApplicationServices

func probe() -> Bool {
    guard AXIsProcessTrusted() else { print("未获得辅助功能授权"); return false }
    guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: ComposerLocator.bundleID).first else {
        print("\(ComposerLocator.bundleID) 未启动"); return false
    }
    let locator = ComposerLocator(pid: app.processIdentifier)
    for _ in 0..<10 {
        if let anchor = locator.locate() {
            print("输入框：\(anchor.box)；章鱼外框：\(anchor.ledge)")
            precondition(anchor.ledge.maxY == anchor.box.minY && anchor.ledge.width == 42)
            let start = ProcessInfo.processInfo.systemUptime
            let hits = (0..<20).filter { _ in locator.locate() == anchor }.count
            let ms = Int((ProcessInfo.processInfo.systemUptime - start) * 50)
            print("重复定位：\(hits)/20，平均 \(ms) ms")
            return hits > 0
        }
        Thread.sleep(forTimeInterval: 0.20)
    }
    print("未识别到可见的输入框，不显示浮层")
    return false
}

func selfCheck(png: String?) throws {
    let win = CGRect(x: -300, y: -50, width: 1600, height: 1000)
    let box = CGRect(x: 120, y: 700, width: 600, height: 120)
    let free = Perch(box: box, window: win, obstacles: [])!
    precondition(free.ledge.midX == box.midX && free.ledge.maxY == box.minY)
    precondition(free.panelFrame(primaryTop: 982).minY == 282)
    for (dx, center): (CGFloat, CGFloat) in [(-100, 320), (100, 520), (-4096, 157), (4096, 683)] {
        let shifted = Perch(box: box, window: win, obstacles: [], offset: dx)!
        precondition(shifted.ledge.midX == center && shifted.ledge.maxY == 700)
    }
    var hold = AnchorHold()
    precondition(hold.resolve(free, at: 10) == free)
    precondition(hold.resolve(nil, at: 10.45) == free)
    precondition(hold.resolve(nil, at: 10.8) == nil)
    precondition(hold.resolve(free, at: 11) == free)
    for classes in [["group/questionnaire"], ["group/questionnaire-choice"], ["group/drawer-popup"],
                    ["fixed", "inset-0", "z-50", "min-h-dvh", "ease-drawer"],
                    ["!size-full", "cursor-grab"], ["!inset-0", "!size-full", "!max-h-none", "!max-w-none"]] {
        precondition(ComposerLocator.coversComposer(Set(classes)))
        precondition(hold.resolve(free, at: 11.01, covered: true) == nil)
        precondition(hold.resolve(nil, at: 11.02) == nil)
        precondition(hold.resolve(free, at: 11.03) == free)
    }
    precondition(!ComposerLocator.coversComposer(["ProseMirror", "cursor-text", "!size-full", "group/questionnaire-help"]))
    precondition(!ComposerLocator.coversComposer(["cursor-grab"]))
    precondition(ComposerLocator.codeComposer(["inputContainer_cKsPxg"]))
    precondition(ComposerLocator.codeComposer(["inputContainer_07S1Yg"]))
    precondition(!ComposerLocator.codeComposer(["inputContainerBackground_cKsPxg"]))
    precondition(ComposerLocator.codeEditor(["messageInput_cKsPxg"]))
    precondition(!ComposerLocator.codeEditor(["messageInputContainer_cKsPxg", "mentionMirror_cKsPxg"]))
    // VS Code Chat composer and the widgets that cover it.
    precondition(ComposerLocator.chatBox(["chat-input-container"]) && !ComposerLocator.chatBox(["chat-input-toolbars"]))
    precondition(ComposerLocator.chatHost(["interactive-input-part", "chat-input-surface-stack", "chat-pet-host"]))
    precondition(ComposerLocator.chatEditor(role: "AXTextArea", ["native-edit-context"]))
    precondition(!ComposerLocator.chatEditor(role: "AXGroup", ["native-edit-context"]))
    for classes in [["context-view"], ["quick-input-widget", "show-file-icons"], ["editor-widget", "suggest-widget"], ["notification-toast"]] {
        precondition(ComposerLocator.coversComposer(Set(classes)), "\(classes)")
    }
    precondition(!ComposerLocator.coversComposer(["chat-input-notice", "chat-input-notification-widget"]))
    hold = AnchorHold()
    precondition(hold.resolve(nil, at: 11.1) == nil)
    // Re-probe below the notice, not at the raised ledge, even after focus leaves Chat.
    let sidebar = CGRect(x: 1157, y: 721, width: 265, height: 104)
    let stack = CGRect(x: 1157, y: 608, width: 265, height: 217)
    let sidebarWindow = CGRect(x: 0, y: 34, width: 1440, height: 855)
    let stacked = Perch(box: stack, window: sidebarWindow, obstacles: [], input: sidebar)!
    precondition(stacked.ledge.maxY == 608 && stacked.inputProbe.y == 737)
    precondition(sidebar.contains(stacked.inputProbe) && stacked.inputProbe == Perch.probe(in: sidebar))
    let tall = CGRect(x: -248, y: 385, width: 358, height: 435)
    let next = Perch(box: tall, window: win, obstacles: [])!
    precondition(next.ledge.midX == tall.midX && next.ledge.maxY == tall.minY)
    let block = CGRect(x: 120, y: 663, width: 375, height: 29)
    let shifted = Perch(box: box, window: win, obstacles: [block])!
    precondition(shifted.ledge.minX >= block.maxX + 8 && shifted.ledge.maxY == box.minY)
    precondition(Perch(box: box, window: win, obstacles: [box.offsetBy(dx: 0, dy: -45)]) == nil)
    precondition(Perch(box: box.offsetBy(dx: 0, dy: 500), window: win, obstacles: []) == nil)
    precondition(Octopus.rows.count == 5 && Octopus.rows.allSatisfy { $0.count == 17 && $0.allSatisfy { $0 == "." || Octopus.ink[$0] != nil } })
    precondition(Octopus.size.width * Octopus.sourceSize.height == Octopus.sourceSize.width * Octopus.size.height)
    let dots = String(repeating: "0000", count: 1023)
    let pet = Companion(dots + "f008")!
    precondition(pet.colors[0] == nil && pet.colors[1023]!.redComponent == 1)
    precondition(abs(pet.colors[1023]!.alphaComponent - 8.0/15) < 0.001)
    precondition(Companion(dots) == nil && Companion(dots + "0000") == nil && Companion(dots + "gggg") == nil)
    let panel = makePanel()
    // Drag from the default spot (399): free, clamped to the 16pt margins, and back through the offset.
    precondition(free.dragged(by: -100, from: 399) == (299, -100))
    precondition(free.dragged(by: -1000, from: 399) == (136, -263))
    precondition(free.dragged(by: 1000, from: 399) == (662, 263))
    precondition(Perch(box: box, window: win, obstacles: [], offset: -263)?.ledge.minX == 136)
    precondition(Perch(box: box, window: win, obstacles: [], offset: 263)?.ledge.minX == 662)
    precondition(!panel.ignoresMouseEvents && !panel.isOpaque && !panel.hasShadow && !panel.canBecomeKey)
    precondition((panel.contentView as? OctopusView)?.acceptsFirstMouse(for: nil) == true)
    // Seeds must reach both the bottom composer of an open chat and the centered new-chat one.
    let idevWindow = CGRect(x: 1, y: 33, width: 1492, height: 835)
    let chatInput = CGRect(x: 519, y: 706, width: 736, height: 120)
    let homeInput = CGRect(x: 519, y: 481, width: 736, height: 120)
    precondition(ComposerLocator.seeds(in: idevWindow, phase: 0).contains { chatInput.contains($0) })
    precondition(ComposerLocator.seeds(in: idevWindow, phase: 0).contains { homeInput.contains($0) })
    // The official new-chat mascot (aria-hidden, so invisible to AX) covers the input's top-right corner.
    let mascot = Perch.mascot(beside: homeInput)
    precondition(mascot == CGRect(x: 1143, y: 394, width: 124, height: 124))
    let home = Perch(box: homeInput, window: idevWindow, obstacles: [mascot], offset: 276)!
    precondition(home.ledge.maxX <= mascot.minX - 8 && home.ledge.minX == 1093)
    // Test the same gesture → trajectory path used by the native panel.
    let view = panel.contentView as! OctopusView
    var clicks = 0, drops: [CGFloat] = [], springs: [Int] = []
    // Short taps and charged holds share one release path; a tap is a zero-distance hop.
    view.onJump = { held, dx in
        let hop = free.jump(held: held, dx: dx)
        if hop.distance != 0 { springs.append(Int(hop.distance.rounded())) } else { clicks += 1 }
    }
    view.onDrop = { drops.append($0) }
    view.pointer = { $0.locationInWindow.x }
    func mouse(_ type: NSEvent.EventType, _ x: CGFloat, at time: TimeInterval = 0) -> NSEvent {
        NSEvent.mouseEvent(with: type, location: NSPoint(x: x, y: 10), modifierFlags: [], timestamp: time,
                           windowNumber: panel.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!
    }
    view.mouseDown(with: mouse(.leftMouseDown, 10))
    view.mouseDragged(with: mouse(.leftMouseDragged, 12))
    view.mouseUp(with: mouse(.leftMouseUp, 12))
    precondition(clicks == 1 && drops.isEmpty)
    view.mouseDown(with: mouse(.leftMouseDown, 10))
    view.mouseDragged(with: mouse(.leftMouseDragged, 30))
    view.mouseUp(with: mouse(.leftMouseUp, 30))
    precondition(clicks == 1 && drops == [20])
    // A stationary hold charges instead of becoming a tap; movement after charging
    // chooses the spring direction without becoming a saved drag.
    view.mouseDown(with: mouse(.leftMouseDown, 100, at: 20))
    view.mouseUp(with: mouse(.leftMouseUp, 100, at: 20.8))
    precondition(clicks == 1 && drops == [20] && springs == [161], "Stationary hold did not launch: clicks=\(clicks), drops=\(drops), springs=\(springs), charge=\(view.chargeProgress), squash=\(view.squash)")
    view.mouseDown(with: mouse(.leftMouseDown, 100, at: 30))
    view.mouseDragged(with: mouse(.leftMouseDragged, 90, at: 30.4))
    view.mouseUp(with: mouse(.leftMouseUp, 90, at: 30.8))
    precondition(springs == [161, -161], "Charged movement did not choose the left launch")
    view.mouseDown(with: mouse(.leftMouseDown, 10, at: 40))
    view.mouseDragged(with: mouse(.leftMouseDragged, 13, at: 40.1))
    view.mouseUp(with: mouse(.leftMouseUp, 25, at: 42))
    precondition(drops == [20, 15] && springs.count == 2)
    let start = ProcessInfo.processInfo.systemUptime
    view.mouseDown(with: mouse(.leftMouseDown, 10, at: start))
    RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.48))
    precondition(view.squash > 0)
    view.cancelPress()
    view.mouseUp(with: mouse(.leftMouseUp, 10, at: start + 1))
    precondition(view.squash == 0 && springs.count == 2 && clicks == 1 && drops.count == 2)
    precondition(home.jump(held: 1100, dx: 0).distance == -224)
    precondition(shifted.jump(held: 1100, dx: 0).distance == 159)
    let tight = Perch(box: box, window: win, obstacles: [CGRect(x: 450, y: 680, width: 16, height: 20)])!
    precondition(tight.jump(held: 1100, dx: 10).distance == 1)
    precondition(panel.frame.size == Octopus.size && panel.styleMask.contains(.nonactivatingPanel))
    precondition(Perch(box: box, window: win, obstacles: [block], offset: -100)?.ledge.minX == 503)
    print("通过：追问/图片前景判定、立即隐藏和恢复、居中贴边、水平偏移及限位、拖动限位与回写、短暂丢失与过期、多行跟随、副屏坐标、避开按钮、无空间隐藏、透明、接收拖动、不抢焦点")
    if let png {
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(Octopus.sourceSize.width), pixelsHigh: Int(Octopus.sourceSize.height),
                                      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                      colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        NSGraphicsContext.current?.shouldAntialias = false
        Octopus.draw(in: CGRect(origin: .zero, size: Octopus.sourceSize))
        NSGraphicsContext.restoreGraphicsState()
        try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: png), options: .withoutOverwriting)
    }
}

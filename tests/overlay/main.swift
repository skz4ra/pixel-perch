import Cocoa
import ApplicationServices

guard AXIsProcessTrusted(), let pid = Int32(CommandLine.arguments[1]) else { exit(77) }
let locator = ComposerLocator(pid: pid)
let app = AXUIElementCreateApplication(pid)
var original: Perch?
while let mode = readLine() {
    let value = locator.locate(offset: 137)
    if original == nil { original = value }
    var evidence: [String] = []
    if CommandLine.arguments.contains("--trace"), let box = original?.box {
        var hit: AXUIElement?
        let y = mode == "small" ? box.minY - 165 : mode == "short" ? box.minY - 15 : box.minY + 16
        AXUIElementCopyElementAtPosition(app, Float(box.midX), Float(y), &hit)
        for _ in 0..<18 {
            guard let h = hit else { break }
            var values: CFArray?
            guard AXUIElementCopyMultipleAttributeValues(h, ["AXRole","AXSubrole","AXDOMClassList","AXParent"] as CFArray, [], &values) == .success,
                let list = values as? [AnyObject] else { break }
            let tokens = (list[2] as? [String] ?? []).filter { ["mission-composer","border-2","ProseMirror","group/questionnaire","group/drawer-popup","!size-full","cursor-grab"].contains($0) }
            let role = list[0] as? String ?? "?"
            evidence.append(role + (list[1] as? String ?? "") + tokens.joined(separator:","))
            if role == "AXWebArea" || CFGetTypeID(list[3]) != AXUIElementGetTypeID() { break }
            hit = (list[3] as! AXUIElement)
        }
    }
    print(value == nil ? "hidden" : value == original ? "original" : "moved", mode, evidence.joined(separator:"/"))
    fflush(stdout)
}

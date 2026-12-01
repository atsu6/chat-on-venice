// One owned synthetic screen. Pixel answers are intentionally absent from accessibility text.
import AppKit
let args = CommandLine.arguments
precondition(args.count == 4)
let title = args[1], code = args[2], closeFile = args[3]
final class Card: NSView {
    override var isFlipped: Bool { true }
    override func draw(_ dirtyRect: NSRect) {
        NSColor.white.setFill(); bounds.fill()
        let heading: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 22), .foregroundColor: NSColor.black]
        ("SYNTHETIC SCREEN" as NSString).draw(at: NSPoint(x: 190, y: 25), withAttributes: heading)
        let large: [NSAttributedString.Key: Any] = [.font: NSFont.monospacedSystemFont(ofSize: 64, weight: .bold), .foregroundColor: NSColor.black]
        (code as NSString).draw(at: NSPoint(x: 235, y: 85), withAttributes: large)
        NSColor.systemRed.setFill()
        for x in [190.0, 390.0] { NSBezierPath(ovalIn: NSRect(x: x, y: 190, width: 60, height: 60)).fill() }
        NSColor.systemBlue.setFill()
        for x in [80.0, 220.0, 360.0, 500.0] { NSBezierPath(rect: NSRect(x: x, y: 285, width: 48, height: 48)).fill() }
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let window = NSWindow(contentRect: NSRect(x: 80, y: 100, width: 640, height: 420), styleMask: [.titled, .closable], backing: .buffered, defer: false)
window.title = title; window.isReleasedWhenClosed = false
let root = NSView(frame: NSRect(x: 0, y: 0, width: 640, height: 420))
let card = Card(frame: NSRect(x: 0, y: 55, width: 640, height: 365))
card.setAccessibilityElement(true); card.setAccessibilityRole(.image); card.setAccessibilityLabel("Synthetic visual card")
root.addSubview(card)
let button = NSButton(title: "Fixture action", target: nil, action: nil); button.frame = NSRect(x: 245, y: 10, width: 150, height: 35); root.addSubview(button)
window.contentView = root; window.orderFront(nil)
let timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { _ in
    if FileManager.default.fileExists(atPath: closeFile) { app.terminate(nil) }
}
print("VISION_FIXTURE_READY"); fflush(stdout)
app.run()

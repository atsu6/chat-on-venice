// One owned synthetic screen. Pixel answers are intentionally absent from accessibility text.
import AppKit
let args = CommandLine.arguments
precondition(args.count == 4)
let title = args[1], code = args[2], closeFile = args[3]
// Optional synthetic variants; existing invocations retain the original 2/4 card.
func shapeCount(_ key: String, _ fallback: Int) -> Int {
    guard let raw = ProcessInfo.processInfo.environment[key] else { return fallback }
    guard let value = Int(raw), (1...4).contains(value) else { fatalError("Invalid synthetic shape count") }
    return value
}
let redCount = shapeCount("COS_VISION_RED_CIRCLES", 2)
let blueCount = shapeCount("COS_VISION_BLUE_SQUARES", 4)
let redPositions: [Double] = redCount == 2 ? [190, 390] : redCount == 1 ? [290] : (0..<redCount).map { 90 + Double($0) * 400 / Double(redCount - 1) }
let bluePositions: [Double] = blueCount == 1 ? [296] : (0..<blueCount).map { 80 + Double($0) * 420 / Double(blueCount - 1) }
final class Card: NSView {
    override var isFlipped: Bool { true }
    override func draw(_ dirtyRect: NSRect) {
        NSColor.white.setFill(); bounds.fill()
        let heading: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 22), .foregroundColor: NSColor.black]
        ("SYNTHETIC SCREEN" as NSString).draw(at: NSPoint(x: 190, y: 25), withAttributes: heading)
        let large: [NSAttributedString.Key: Any] = [.font: NSFont.monospacedSystemFont(ofSize: 64, weight: .bold), .foregroundColor: NSColor.black]
        (code as NSString).draw(at: NSPoint(x: 235, y: 85), withAttributes: large)
        NSColor.systemRed.setFill()
        for x in redPositions { NSBezierPath(ovalIn: NSRect(x: x, y: 190, width: 60, height: 60)).fill() }
        NSColor.systemBlue.setFill()
        for x in bluePositions { NSBezierPath(rect: NSRect(x: x, y: 285, width: 48, height: 48)).fill() }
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

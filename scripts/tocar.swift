// Clica num ponto da mesa do Mac. Uso: tocar.swift x y
import CoreGraphics
import Foundation

let p = CGPoint(x: Double(CommandLine.arguments[1])!, y: Double(CommandLine.arguments[2])!)
for (type, pause) in [(CGEventType.mouseMoved, 0.3), (.leftMouseDown, 0.12), (.leftMouseUp, 0.3)] {
    CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
    Thread.sleep(forTimeInterval: pause)
}

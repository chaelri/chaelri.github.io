// UltWearKey: Cmd+Shift+B anywhere toggles the Sony ULT WEAR headphones (connect / disconnect).
import Cocoa
import Carbon
import IOBluetooth
import CoreBluetooth

let address = "E4-98-E0-11-F5-68"
var busy = false

// The notch island (battery-island) shows Connected / Disconnected and plays the sound.
func island(_ mode: String) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: NSHomeDirectory() + "/chaelri.github.io/battery-island/island")
    p.arguments = [mode, "ULT WEAR"]
    try? p.run()
}

func connect() {
    if busy { return }
    busy = true
    DispatchQueue.global().async {
        defer { busy = false }
        guard let dev = IOBluetoothDevice(addressString: address) else { NSSound(named: "Basso")?.play(); return }
        if dev.isConnected() { dev.closeConnection(); island("buds-off"); return }
        NSSound(named: "Pop")?.play()
        for _ in 0..<3 {
            if dev.openConnection() == kIOReturnSuccess || dev.isConnected() {
                island("buds-on"); return
            }
            Thread.sleep(forTimeInterval: 1.5)
        }
        NSSound(named: "Basso")?.play()
    }
}

var ref: EventHotKeyRef?
var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in connect(); return noErr }, 1, &spec, nil, nil)
RegisterEventHotKey(UInt32(kVK_ANSI_B), UInt32(cmdKey | shiftKey), EventHotKeyID(signature: 0x554C5457, id: 1), GetApplicationEventTarget(), 0, &ref)

// Bluetooth permission at launch -> /tmp/ultwear-auth.txt (0 not asked yet, 2 denied, 3 allowed)
try? "\(CBManager.authorization.rawValue)".write(toFile: "/tmp/ultwear-auth.txt", atomically: true, encoding: .utf8)

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
app.run()

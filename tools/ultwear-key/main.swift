// UltWearKey: Cmd+Shift+B anywhere toggles the Sony ULT WEAR headphones (connect / disconnect).
import Cocoa
import Carbon
import IOBluetooth

let address = "E4-98-E0-11-F5-68"
var busy = false

func connect() {
    if busy { return }
    busy = true
    DispatchQueue.global().async {
        defer { busy = false }
        guard let dev = IOBluetoothDevice(addressString: address) else { NSSound(named: "Basso")?.play(); return }
        if dev.isConnected() { dev.closeConnection(); NSSound(named: "Tink")?.play(); return }
        NSSound(named: "Pop")?.play()
        for _ in 0..<3 {
            if dev.openConnection() == kIOReturnSuccess || dev.isConnected() {
                NSSound(named: "Glass")?.play(); return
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

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
app.run()

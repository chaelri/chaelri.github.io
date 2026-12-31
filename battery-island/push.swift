// One-off phone push through the island's own Web Push subscription, ignoring the "chat is open" skip.
// Usage: swift battery-island/push.swift "Title" "Body" [tag]
import Foundation
import CryptoKit

func base(_ d: Data) -> String { d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
func unbase(_ t: String) -> Data? { var s = t.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/"); while s.count % 4 != 0 { s += "=" }; return Data(base64Encoded: s) }
func die(_ m: String) -> Never { FileHandle.standardError.write((m + "\n").data(using: .utf8)!); exit(1) }

let a = CommandLine.arguments
let title = a.count > 1 ? a[1] : "Island", body = a.count > 2 ? a[2] : "Test", tag = a.count > 3 ? a[3] : "hello"
guard let subData = UserDefaults(suiteName: "com.charlie.island")?.data(forKey: "remotePush")
        ?? UserDefaults(suiteName: "island")?.data(forKey: "remotePush"),
      let sub = try? JSONSerialization.jsonObject(with: subData) as? [String: Any],
      let endpoint = sub["endpoint"] as? String, let url = URL(string: endpoint), let host = url.host,
      let keys = sub["keys"] as? [String: Any], let p256 = (keys["p256dh"] as? String).flatMap(unbase),
      let auth = (keys["auth"] as? String).flatMap(unbase),
      let phone = try? P256.KeyAgreement.PublicKey(x963Representation: p256) else { die("no push subscription") }
guard let raw = FileManager.default.contents(atPath: NSHomeDirectory() + "/bling/secrets/remote-vapid"),
      let vapid = try? P256.Signing.PrivateKey(rawRepresentation: raw) else { die("no vapid key") }

let payload = try! JSONSerialization.data(withJSONObject: ["web_push": 8030, "title": title, "body": body, "tag": tag,
    "notification": ["title": title, "body": body, "tag": tag, "navigate": "https://chaelri.github.io/island-remote/",
                     "icon": "https://chaelri.github.io/island-remote/icon.png"]])
let mine = P256.KeyAgreement.PrivateKey()
let shared = try! mine.sharedSecretFromKeyAgreement(with: phone)
let ourKey = mine.publicKey.x963Representation
let ikm = HKDF<SHA256>.expand(pseudoRandomKey: HKDF<SHA256>.extract(inputKeyMaterial: SymmetricKey(data: shared.withUnsafeBytes { Data($0) }), salt: auth),
                              info: Data("WebPush: info".utf8) + Data([0]) + p256 + ourKey, outputByteCount: 32)
var salt = [UInt8](repeating: 0, count: 16); _ = SecRandomCopyBytes(kSecRandomDefault, 16, &salt)
let prk = HKDF<SHA256>.extract(inputKeyMaterial: ikm, salt: Data(salt))
let cek = HKDF<SHA256>.expand(pseudoRandomKey: prk, info: Data("Content-Encoding: aes128gcm".utf8) + Data([0]), outputByteCount: 16)
let nonce = HKDF<SHA256>.expand(pseudoRandomKey: prk, info: Data("Content-Encoding: nonce".utf8) + Data([0]), outputByteCount: 12)
let sealed = try! AES.GCM.seal(payload + Data([2]), using: cek, nonce: try! AES.GCM.Nonce(data: nonce.withUnsafeBytes { Data($0) }))
let bodyData = Data(salt) + Data([0, 0, 0x10, 0, UInt8(ourKey.count)]) + ourKey + sealed.ciphertext + sealed.tag

let header = base(Data(#"{"typ":"JWT","alg":"ES256"}"#.utf8))
let claims = try! JSONSerialization.data(withJSONObject: ["aud": "https://" + host, "exp": Int(Date().timeIntervalSince1970) + 12 * 3600,
                                                         "sub": "https://chaelri.github.io/island-remote/"])
let unsigned = header + "." + base(claims)
let sig = try! vapid.signature(for: Data(unsigned.utf8))
var r = URLRequest(url: url); r.httpMethod = "POST"; r.httpBody = bodyData; r.timeoutInterval = 20
r.setValue("aes128gcm", forHTTPHeaderField: "Content-Encoding")
r.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
r.setValue("3600", forHTTPHeaderField: "TTL"); r.setValue("high", forHTTPHeaderField: "Urgency")
r.setValue("vapid t=\(unsigned).\(base(sig.rawRepresentation)), k=\(base(vapid.publicKey.x963Representation))", forHTTPHeaderField: "Authorization")
let done = DispatchSemaphore(value: 0)
URLSession.shared.dataTask(with: r) { _, resp, err in
    print("push status \((resp as? HTTPURLResponse)?.statusCode ?? 0) \(err?.localizedDescription ?? "")"); done.signal()
}.resume()
done.wait()

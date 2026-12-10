# island-remote

Phone remote for battery-island (chat with the island's Claude sessions from an iPhone, at home or outside).

- Firebase project: `island-remote-5e1662` (free Spark, no billing)
- Realtime Database: https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app
- Rules: `database.rules.json`, deploy with
  `curl -X PUT -H "Authorization: Bearer $(gcloud auth print-access-token)" https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app/.settings/rules.json --data-binary @database.rules.json`

Security: no sign-in and no API key. A pairing QR gives the phone a random channel ID (43+ chars, never listable) and an AES-GCM key. Every message is encrypted end to end; the database only sees `{iv, ct}`.

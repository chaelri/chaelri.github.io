# Home network: PLDT Fibr + Valorant lag (2026-12-06)

Context for any Claude session on the Windows PC (Ryzen 5 2600, GTX 1050 Ti, Win 11, PLDT Fiber 300 Mbps).

## Problem
Valorant lag on PLDT. A friend (rats) suggested switching DNS to Cloudflare. He has never hit the PLDT issue with it (3-7 ms ping in Valorant/League). Only side effect he noticed: a sudden drop in download/upload speed.

## What was tried on the router
- Router: PLDT HG8145X6-10 (Huawei), admin at https://192.168.1.1 (self-signed cert, click through the Chrome privacy warning; http:// does not load).
- LAN > DHCP Server Configuration: Primary/Secondary DNS fields are greyed out and cannot be edited, even with DHCP Relay unticked (tested, applied, then restored). Looks ISP-locked (TR069 WAN connection `2_TR069_INTERNET_R_VID_1030`).
- Router is back to its original settings (DHCP Relay ON). Do not retry the relay trick.
- Mac (192.168.1.1 gateway) already lists 2606:4700:4700::1111 (Cloudflare IPv6) first in its DNS.

## Fix to do on the PC (not done yet)
Set the adapter DNS manually to Cloudflare:
- Settings > Network & internet > adapter > DNS server assignment > Edit > Manual > IPv4 on: 1.1.1.1 / 1.0.0.1
- Or admin PowerShell (swap the adapter name):
  `Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ServerAddresses 1.1.1.1,1.0.0.1`
- Verify: `Get-DnsClientServerAddress`, `ipconfig /flushdns`, then `nslookup example.com` should show 1.1.1.1 as the server.
- Undo: `Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ResetServerAddresses`

## Notes
- DNS only affects name lookups, not in-game ping. If lag persists, test ping/jitter/loss to the Valorant server and try wired vs Wi-Fi before blaming DNS.
- Optional later: ask PLDT to unlock DNS, or use the admin (superadmin) account if Charlie has it.

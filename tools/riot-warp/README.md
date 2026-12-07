# Valorant / Riot not connecting on PLDT

**Solution: Cloudflare WARP.** Changing DNS does not fix it.

## Cause (found 2026-12-07)

IPv4 connections from PLDT to Cloudflare were being dropped, and Riot's login, config and
match services sit behind Cloudflare. TCP success to Cloudflare was about 25%; Google,
GitHub and others were 100%. DNS returned the same addresses on every resolver, and no
Cloudflare address range was healthy enough to pin in the hosts file.

## Set up a PC

1. Copy `setup.ps1` to the PC (or open this repo there).
2. In PowerShell, from the folder holding the file:

   ```
   powershell -ExecutionPolicy Bypass -File setup.ps1
   ```

3. Click **Yes** on the admin prompt.
4. Fully exit the Riot Client and open it again.

Running the script accepts Cloudflare WARP's terms. The app's own setup screen may say
"Something went wrong"; the script registers from the command line instead.

Riot's game server ranges are excluded from WARP, so WARP can stay on while playing.
Check ping in the Range or a Deathmatch first (not yet verified in a real match).

## Turn off / remove

- Off: cloud icon near the clock, or `warp-cli disconnect`.
- Remove: `winget uninstall Cloudflare.Warp`.

Once PLDT fixes the route, WARP is no longer needed. Test by turning it off and logging in.

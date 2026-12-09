using System.Diagnostics;
using System.Net.Http;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace ClickFlow;

/// "Find in Chrome, click": runs the step's JavaScript in a Chrome tab over the DevTools
/// protocol, turns the element it returns into physical screen pixels, and hands that point to
/// the normal native click. Chrome (136+) only opens the debugging port on a non-default
/// profile, so this uses its own profile under the ClickFlow folder: sign in there once.
public static class PageFinder
{
    const int Port = 9222;
    static readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(3) };
    static string Http(string path) => $"http://127.0.0.1:{Port}{path}";
    public static string ProfileDir => Path.Combine(Store.Directory, "chrome-profile");

    [DllImport("user32.dll")] static extern uint GetDpiForWindow(nint hwnd);

    /// Screen pixel to click, or an EngineException when nothing matched in time.
    public static async Task<Point> Locate(Step step, CancellationToken ct)
    {
        var code = step.Text.Trim().TrimEnd(';');
        if (code.Length == 0) throw new EngineException("There is no JavaScript to run");
        await EnsureChrome(ct);

        var timeout = TimeSpan.FromSeconds(Math.Max(1, step.Seconds));
        var sw = Stopwatch.StartNew();
        string last = "nothing matched";
        while (true)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                var tab = await PickTab(step.Url, ct);
                if (tab == null) last = "no matching Chrome tab is open";
                else
                {
                    var hwnd = FocusTab(tab);
                    var os = hwnd != 0 ? Math.Max(96, GetDpiForWindow(hwnd)) / 96.0 : 1.0;
                    var found = await Evaluate(tab["webSocketDebuggerUrl"]!.GetValue<string>(), Wrap(code, os), ct);
                    if (found.error != null) last = found.error;
                    else if (found.point is { } p) return p;
                    else last = "the JavaScript returned nothing";
                }
            }
            catch (EngineException) { throw; }
            catch (OperationCanceledException) { throw; }
            catch (Exception e) { last = e.Message; }
            if (sw.Elapsed >= timeout) throw new EngineException($"Not found in Chrome after {(int)timeout.TotalSeconds} s ({last})");
            await Task.Delay(400, ct);
        }
    }

    /// The user's expression, then the maths from CSS pixels in the page to screen pixels.
    /// screenX/Y and outerWidth/Height are in DIPs (OS scale); a zoomed page has dpr = os * zoom.
    static string Wrap(string code, double os) => $$"""
        (async () => {
          const v = await (
        {{code}}
          );
          if (!v) return null;
          let cx, cy;
          if (v instanceof Element) {
            v.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
            const b = v.getBoundingClientRect();
            if (b.width === 0 && b.height === 0) return null;
            cx = b.left + b.width / 2; cy = b.top + b.height / 2;
          } else if (typeof v.x === 'number' && typeof v.y === 'number') { cx = v.x; cy = v.y; }
          else return null;
          const dpr = window.devicePixelRatio, os = {{os.ToString(System.Globalization.CultureInfo.InvariantCulture)}};
          const side = (window.outerWidth - window.innerWidth * dpr / os) / 2;
          const top = window.outerHeight - window.innerHeight * dpr / os - side;
          return { x: (window.screenX + side) * os + cx * dpr, y: (window.screenY + top) * os + cy * dpr };
        })()
        """;

    /// Adds the ClickFlow profile, so the link goes to the Chrome the finder can talk to.
    public static ProcessStartInfo WithAutomation(this ProcessStartInfo psi, bool on)
    {
        if (on) { psi.ArgumentList.Add($"--user-data-dir={ProfileDir}"); psi.ArgumentList.Add($"--remote-debugging-port={Port}"); }
        return psi;
    }

    internal static async Task EnsureChrome(CancellationToken ct)
    {
        if (await Reachable()) return;
        var chrome = ClickEngine.ChromePath() ?? throw new EngineException("Chrome isn't installed");
        Directory.CreateDirectory(ProfileDir);
        Process.Start(new ProcessStartInfo(chrome)
        {
            UseShellExecute = false,
            ArgumentList = { $"--remote-debugging-port={Port}", "--remote-allow-origins=*", $"--user-data-dir={ProfileDir}", "--no-first-run", "--no-default-browser-check" },
        })?.Dispose();
        var sw = Stopwatch.StartNew();
        while (sw.Elapsed < TimeSpan.FromSeconds(15))
        {
            ct.ThrowIfCancellationRequested();
            await Task.Delay(300, ct);
            if (await Reachable()) return;
        }
        throw new EngineException("Chrome didn't open its debugging port");
    }

    static async Task<bool> Reachable()
    {
        try { using var r = await http.GetAsync(Http("/json/version")); return r.IsSuccessStatusCode; }
        catch (Exception) { return false; }
    }

    /// The first page tab whose address contains the filter (any page tab when it is empty).
    static async Task<JsonNode?> PickTab(string filter, CancellationToken ct)
    {
        var json = JsonNode.Parse(await http.GetStringAsync(Http("/json/list"), ct))!.AsArray();
        var f = filter.Trim();
        return json.FirstOrDefault(t => t?["type"]?.GetValue<string>() == "page"
            && (f.Length == 0 || (t["url"]?.GetValue<string>() ?? "").Contains(f, StringComparison.OrdinalIgnoreCase)));
    }

    /// Selects the tab and brings its window to the front; returns that window (0 when not found).
    static nint FocusTab(JsonNode tab)
    {
        try { http.GetStringAsync(Http("/json/activate/" + tab["id"]!.GetValue<string>())).Wait(2000); } catch (Exception) { }
        var title = tab["title"]?.GetValue<string>() ?? "";
        var win = ClickEngine.ChromeWindows().FirstOrDefault(w => title.Length > 0 && w.Title.StartsWith(title, StringComparison.Ordinal))
            ?? ClickEngine.ChromeWindows().FirstOrDefault();
        if (win == null) return 0;
        ClickEngine.Activate(win.Hwnd);
        Thread.Sleep(250);
        return win.Hwnd;
    }

    static async Task<(Point? point, string? error)> Evaluate(string wsUrl, string expression, CancellationToken ct)
    {
        using var ws = new ClientWebSocket();
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(10));
        await ws.ConnectAsync(new Uri(wsUrl), cts.Token);
        var req = new JsonObject
        {
            ["id"] = 1,
            ["method"] = "Runtime.evaluate",
            ["params"] = new JsonObject { ["expression"] = expression, ["awaitPromise"] = true, ["returnByValue"] = true, ["userGesture"] = true },
        };
        await ws.SendAsync(Encoding.UTF8.GetBytes(req.ToJsonString()), WebSocketMessageType.Text, true, cts.Token);

        var buf = new byte[1 << 16];
        while (true)
        {
            using var ms = new MemoryStream();
            WebSocketReceiveResult r;
            do
            {
                r = await ws.ReceiveAsync(buf, cts.Token);
                ms.Write(buf, 0, r.Count);
            } while (!r.EndOfMessage);
            var msg = JsonNode.Parse(Encoding.UTF8.GetString(ms.ToArray()))!;
            if (msg["id"]?.GetValue<int>() != 1) continue;   // events share the socket
            if (msg["error"] is { } err) return (null, err["message"]?.GetValue<string>() ?? "DevTools error");
            var res = msg["result"]!;
            if (res["exceptionDetails"] is { } ex)
                return (null, ex["exception"]?["description"]?.GetValue<string>()?.Split('\n')[0] ?? ex["text"]?.GetValue<string>() ?? "JavaScript error");
            var val = res["result"]?["value"];
            if (val is JsonObject o && o["x"] != null && o["y"] != null)
                return (new Point((int)Math.Round(o["x"]!.GetValue<double>()), (int)Math.Round(o["y"]!.GetValue<double>())), null);
            return (null, null);
        }
    }
}

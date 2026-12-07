// What the island reads from disk: sessions, transcripts, usage, and the files it hands to VS Code.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using IOPath = System.IO.Path;

namespace Island
{
    class Limit { public string Kind; public double Percent; public double? ResetsAt; }
    class Reply
    {
        public string Id, Title = "", Text = "", Folder = "", Name, Transcript;
        public List<int> Pids = new List<int>();
        public DateTime Until, Arrived;
    }
    class Live { public string Id, State, Detail, Name, Folder, Transcript; public List<int> Pids; public double At; }
    class Chip { public string Id, Name, Status; public System.Windows.Media.Color Color; public bool Busy; public Reply Reply; public Live Live; }
    class Viewing { public string Id, Name, Folder, Transcript; public List<int> Pids; }
    enum Kind { Me, Read, Claude, Tool, Result, Queued, Done, Ended, Failed }
    class Message { public string Id; public Kind Kind; public string Text; public List<string> Images = new List<string>(); }
    class ToolGroup
    {
        public List<Message> Messages = new List<Message>();
        public string Id => Messages[0].Id;
        public bool Tools => Messages[0].Kind == Kind.Tool || Messages[0].Kind == Kind.Result;
    }
    class Sent { public string Session, Text; public int Before; }

    static class Json
    {
        public static JsonElement? Parse(string text)
        {
            try { using var d = JsonDocument.Parse(text); return d.RootElement.Clone(); }
            catch (Exception) { return null; }
        }
        public static JsonElement? Get(this JsonElement e, string name) =>
            e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind != JsonValueKind.Null ? v : (JsonElement?)null;
        public static string Str(this JsonElement e, string name) => e.Get(name) is JsonElement v && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        public static double? Num(this JsonElement e, string name) => e.Get(name) is JsonElement v && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : (double?)null;
        public static bool Flag(this JsonElement e, string name) => e.Get(name) is JsonElement v && v.ValueKind == JsonValueKind.True;
        public static IEnumerable<JsonElement> Items(this JsonElement? e) =>
            e is JsonElement v && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : Enumerable.Empty<JsonElement>();
        public static List<int> Ints(this JsonElement e, string name) => e.Get(name).Items().Select(i => i.GetInt32()).ToList();
        public static JsonElement? File(string path) { try { return Parse(Data.ReadAll(path)); } catch (Exception) { return null; } }
    }

    static class Data
    {
        public static double Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() / 1000.0;

        public static string ReadAll(string path)
        {
            using var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            return new StreamReader(f, Encoding.UTF8).ReadToEnd();
        }
        static string Tail(string path, long most)
        {
            try
            {
                using var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                if (f.Length > most) f.Seek(-most, SeekOrigin.End);
                return new StreamReader(f, Encoding.UTF8).ReadToEnd();
            }
            catch (Exception) { return ""; }
        }
        public static void Write(string path, string text)
        {
            Directory.CreateDirectory(IOPath.GetDirectoryName(path));
            File.WriteAllText(path + ".tmp", text, new UTF8Encoding(false));
            File.Move(path + ".tmp", path, true);
        }

        public static string TranscriptPath(string cwd, string session) =>
            IOPath.Combine(Paths.Home, ".claude", "projects", Regex.Replace(cwd, "[^A-Za-z0-9]", "-"), session + ".jsonl");

        // The title Claude Code gave the session, from the end of its transcript.
        public static string Title(string path)
        {
            foreach (var line in Tail(path, 600_000).Split('\n').Reverse())
                if (line.Contains("-title\"") && Json.Parse(line) is JsonElement row)
                {
                    var name = row.Str("customTitle") ?? row.Str("aiTitle");
                    if (name != null) return name;
                }
            return null;
        }

        static double? Stamp(string text) =>
            DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var d) ? d.ToUnixTimeMilliseconds() / 1000.0 : (double?)null;

        // The terminal's closing line. Its verb is not saved, so each turn gets one from its id.
        static string TurnLine(string id, double ms, string stamp)
        {
            string[] verbs = { "Churned", "Baked", "Brewed", "Cooked", "Crunched", "Sautéed", "Worked", "Cogitated" };
            var s = (int)(ms / 1000);
            var line = verbs[id.Sum(c => (int)c) % verbs.Length] + " for " + Span(s);
            if (DateTimeOffset.TryParse(stamp, out var date)) line += " · done " + date.ToLocalTime().ToString("h:mm tt", CultureInfo.InvariantCulture);
            return line;
        }
        static string Span(int s) => s < 60 ? s + "s" : s / 60 + "m " + s % 60 + "s";

        static (string key, double? start, int tokens) turn;
        // When the turn in progress began, and the tokens Claude has written in it.
        public static (double? start, int tokens) TurnSoFar(string path)
        {
            var info = new FileInfo(path);
            if (!info.Exists) return (null, 0);
            var key = path + info.Length;
            if (turn.key == key) return (turn.start, turn.tokens);
            var tokens = new Dictionary<string, int>();   // a reply is written over several lines, each with its total
            double? start = null;
            foreach (var line in Tail(path, 600_000).Split('\n').Reverse())
            {
                if (!line.Contains("\"output_tokens\"") && !line.Contains("\"promptId\"")) continue;
                if (!(Json.Parse(line) is JsonElement row) || row.Flag("isSidechain") || !(row.Get("message") is JsonElement m)) continue;
                if (row.Str("type") == "assistant" && m.Str("id") is string id && m.Get("usage") is JsonElement u && u.Num("output_tokens") is double n)
                    tokens[id] = Math.Max(tokens.GetValueOrDefault(id), (int)n);
                else if (row.Str("type") == "user" && !row.Flag("isMeta") && !m.Get("content").Items().Any(b => b.Str("type") == "tool_result"))
                {
                    start = Stamp(row.Str("timestamp"));
                    break;
                }
            }
            turn = (key, start, tokens.Values.Sum());
            return (turn.start, turn.tokens);
        }
        // "(18s · ↓ 1.7k tokens · thinking)"
        public static string WorkingNote(int seconds, int tokens, string detail)
        {
            var parts = new List<string> { Span(seconds) };
            if (tokens > 0) parts.Add("↓ " + (tokens < 1000 ? tokens.ToString() : (tokens / 1000.0).ToString("0.0", CultureInfo.InvariantCulture) + "k") + " tokens");
            if (!string.IsNullOrEmpty(detail)) parts.Add(char.ToLower(detail[0]) + detail.Substring(1));
            return "(" + string.Join(" · ", parts) + ")";
        }

        // The pictures in a message, written out once so they can be opened again.
        static List<string> Saved(IEnumerable<JsonElement> blocks, string id)
        {
            var folder = Paths.In("pastes", "seen");
            var out_ = new List<string>();
            var n = 0;
            foreach (var block in blocks.Where(b => b.Str("type") == "image"))
            {
                var path = IOPath.Combine(folder, id + "-" + n++ + ".png");
                try
                {
                    if (!File.Exists(path))
                    {
                        var coded = block.Get("source")?.Str("data");
                        if (coded == null) continue;
                        Directory.CreateDirectory(folder);
                        File.WriteAllBytes(path, Convert.FromBase64String(coded));
                    }
                    out_.Add(path);
                }
                catch (Exception) { }
            }
            return out_;
        }

        static string FirstLines(string text)
        {
            var lines = text.Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries);
            var shown = string.Join("\n", lines.Take(4).Select(l => l.Length > 160 ? l.Substring(0, 160) : l.TrimEnd('\r')));
            return lines.Length > 4 ? shown + "\n… " + (lines.Length - 4) + " more lines" : shown;
        }

        static DateTime nextUsageFetch = DateTime.MinValue;
        static readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        // The island keeps usage.json fresh by itself, so the numbers move even when VS Code's extension
        // is not polling. Shares the file with the extension: whoever sees it stale fetches.
        public static async void FreshenUsage()
        {
            var file = Paths.In("usage.json");
            if (DateTime.Now < nextUsageFetch || (File.Exists(file) && (DateTime.Now - File.GetLastWriteTime(file)).TotalSeconds < 90)) return;
            nextUsageFetch = DateTime.Now.AddSeconds(90);
            try
            {
                var token = Json.File(IOPath.Combine(Paths.Home, ".claude", ".credentials.json"))?.Get("claudeAiOauth")?.Str("accessToken");
                if (token == null) return;
                var request = new HttpRequestMessage(HttpMethod.Get, "https://api.anthropic.com/api/oauth/usage");
                request.Headers.Add("Authorization", "Bearer " + token);
                request.Headers.Add("anthropic-beta", "oauth-2025-04-20");
                var response = await http.SendAsync(request);
                var body = response.IsSuccessStatusCode ? Json.Parse(await response.Content.ReadAsStringAsync()) : null;
                if (body?.Get("limits") == null) { nextUsageFetch = DateTime.Now.AddMinutes(5); return; }   // rate limit or expired login
                var limits = new List<Dictionary<string, object>>();
                foreach (var l in body.Value.Get("limits").Items())
                {
                    var model = l.Get("scope")?.Get("model")?.Str("display_name") ?? "";
                    var kind = l.Str("kind");
                    if (model.ToLower().Contains("fable") || kind == null || !(l.Num("percent") is double percent)) continue;
                    var label = kind == "session" ? "Session · 5 hr" : kind == "weekly_all" ? "Weekly · all models" : "Weekly · " + (model.Length == 0 ? kind : model);
                    var row = new Dictionary<string, object> { { "kind", kind }, { "label", label }, { "percent", percent } };
                    if (Stamp(l.Str("resets_at")) is double at) row["resetsAt"] = at * 1000;
                    limits.Add(row);
                }
                Write(file, JsonSerializer.Serialize(new { at = Now * 1000, limits }));
            }
            catch (Exception) { nextUsageFetch = DateTime.Now.AddMinutes(5); }
        }

        // A transcript as the terminal shows it: prompts, Claude's text, tool calls and the start of their output.
        public static List<Message> History(string path)
        {
            var out_ = new List<Message>();
            var queue = new List<string>();   // typed while Claude was busy, not taken yet
            void Add(string id, Kind kind, string raw, List<string> images = null)
            {
                var text = (raw ?? "").Trim();
                if (text.Length == 0) return;
                // A background job that ended: the terminal's green (or red) dot line.
                if (text.StartsWith("<task-notification>"))
                {
                    var summary = Regex.Match(text, "<summary>(.*?)</summary>", RegexOptions.Singleline);
                    if (summary.Success) out_.Add(new Message { Id = id, Kind = text.Contains("<status>completed</status>") ? Kind.Ended : Kind.Failed, Text = summary.Groups[1].Value });
                    return;
                }
                if ((kind == Kind.Me || kind == Kind.Read) && (text.StartsWith("<") || text.StartsWith("[Request interrupted") || text.StartsWith("Base directory for this skill"))) return;
                out_.Add(new Message { Id = id, Kind = kind, Text = text.Length > 20_000 ? text.Substring(0, 20_000) : text, Images = images ?? new List<string>() });
            }
            foreach (var line in Tail(path, 12_000_000).Split('\n'))
            {
                if (!(Json.Parse(line) is JsonElement row)) continue;
                var type = row.Str("type");
                if (type == "queue-operation")
                {
                    var queued = row.Str("content");
                    switch (row.Str("operation"))
                    {
                        case "enqueue": queue.Add(queued ?? ""); break;
                        case "popAll": queue.Clear(); break;
                        default:   // dequeue takes the oldest, remove names the one it takes
                            var i = queued == null ? -1 : queue.IndexOf(queued);
                            if (i < 0 && queue.Count > 0) i = 0;
                            if (i >= 0) queue.RemoveAt(i);
                            break;
                    }
                    continue;
                }
                var uuid = row.Str("uuid");
                if (type == null || uuid == null || row.Flag("isMeta") || row.Flag("isSidechain") || row.Flag("isCompactSummary")) continue;
                if (type == "attachment" && row.Get("attachment") is JsonElement extra && extra.Str("type") == "queued_command")
                {
                    // Typed while Claude was working; with a pasted image the prompt is a list of blocks.
                    var blocks = extra.Get("prompt").Items().ToList();
                    Add(uuid, Kind.Read, extra.Str("prompt") ?? string.Join("\n", blocks.Select(b => b.Str("text")).Where(t => t != null)), Saved(blocks, uuid));
                    continue;
                }
                if (type == "system" && row.Str("subtype") == "turn_duration")
                {
                    Add(uuid, Kind.Done, TurnLine(uuid, row.Num("durationMs") ?? 0, row.Str("timestamp")));
                    continue;
                }
                if ((type != "user" && type != "assistant") || !(row.Get("message")?.Get("content") is JsonElement content)) continue;
                var speaker = type == "user" ? Kind.Me : Kind.Claude;
                if (content.ValueKind == JsonValueKind.String) { Add(uuid, speaker, content.GetString()); continue; }
                var n = 0;
                foreach (var block in ((JsonElement?)content).Items())
                {
                    var id = uuid + "-" + n++;
                    switch (block.Str("type"))
                    {
                        case "text":
                            Add(id, speaker, block.Str("text"), type == "user" ? Saved(((JsonElement?)content).Items(), uuid) : null);
                            break;
                        case "tool_use":
                            var input = block.Get("input");
                            var what = new[] { "description", "file_path", "command", "pattern", "query", "url", "skill" }
                                .Select(k => input?.Str(k)).FirstOrDefault(v => v != null) ?? "";
                            var name = (block.Str("name") ?? "Tool").Split(new[] { "__" }, StringSplitOptions.None).Last();
                            Add(id, Kind.Tool, name + "  " + (what.Length > 120 ? what.Substring(0, 120) : what));
                            break;
                        case "tool_result":
                            var result = block.Str("content") ?? string.Join("\n", block.Get("content").Items().Select(p => p.Str("text")).Where(t => t != null));
                            Add(id, Kind.Result, FirstLines(result));
                            // An answer submitted on a tlw page is the user talking, just from outside the chat.
                            if (result.TrimStart().StartsWith("{") && Json.Parse(result) is JsonElement answer && answer.Get("at") != null
                                && answer.Get("picked") != null && answer.Str("comment") is string comment)
                            {
                                var picked = answer.Get("picked").Items().Select(p => p.ToString()).ToList();
                                var said = new List<string>();
                                if (picked.Count > 0) said.Add("Picked " + string.Join(", ", picked));
                                if (comment.Length > 0) said.Add(comment);
                                Add(id + "-tlw", Kind.Me, string.Join("\n", said));
                            }
                            break;
                    }
                }
            }
            var waiting = queue.Where(q => q.Length > 0 && !q.StartsWith("<")).Select((q, i) => new Message { Id = "queued-" + i, Kind = Kind.Queued, Text = q });
            return out_.Skip(Math.Max(0, out_.Count - 500)).Concat(waiting).ToList();
        }

        // Back-to-back tool calls and their output count as one run.
        public static List<ToolGroup> Folded(IEnumerable<Message> messages)
        {
            var out_ = new List<ToolGroup>();
            foreach (var m in messages.Where(m => m.Kind != Kind.Queued))
            {
                var next = new ToolGroup(); next.Messages.Add(m);
                if (next.Tools && out_.Count > 0 && out_[out_.Count - 1].Tools) out_[out_.Count - 1].Messages.Add(m);
                else out_.Add(next);
            }
            return out_;
        }
        public static string Summary(ToolGroup run)
        {
            var names = run.Messages.Where(m => m.Kind == Kind.Tool).Select(m => m.Text.Split(new[] { "  " }, StringSplitOptions.None)[0]).ToList();
            var rest = names.Count;
            var parts = new List<string>();
            foreach (var (tools, verb, one, many) in new[] {
                (new[] { "Bash", "PowerShell" }, "ran", "shell command", "shell commands"), (new[] { "Read" }, "read", "file", "files"),
                (new[] { "Edit", "Write" }, "made", "edit", "edits") })
            {
                var n = names.Count(tools.Contains);
                if (n > 0) { parts.Add(verb + " " + n + " " + (n == 1 ? one : many)); rest -= n; }
            }
            if (rest > 0) parts.Add("used " + rest + " " + (rest == 1 ? "tool" : "tools"));
            var line = parts.Count == 0 ? "tool output" : string.Join(", ", parts);
            return char.ToUpper(line[0]) + line.Substring(1);
        }

        // How often this text was said by you, ignoring the picture numbers Claude Code gives out.
        public static int Copies(string text, IEnumerable<Message> messages)
        {
            string Bare(string s) => Regex.Replace(Regex.Replace(s, @"\[Image #\d+\]", ""), @"\s", "");
            var want = Bare(text);
            return messages.Count(m => (m.Kind == Kind.Me || m.Kind == Kind.Read || m.Kind == Kind.Queued) && Bare(m.Text) == want);
        }

        public static string Heading(string title)
        {
            var name = title.StartsWith("CODEX") ? "Codex" : "Claude";
            if (title.StartsWith("HEADS")) return "Heads up";
            return title.StartsWith("QUESTION") ? name + " has a question" : name;
        }

        // What Claude Code prints when it opens.
        public static (string version, string model) Info(string session)
        {
            var folder = IOPath.Combine(Paths.Home, ".claude", "sessions");
            if (!Directory.Exists(folder)) return ("", "");
            foreach (var file in Directory.GetFiles(folder, "*.json"))
            {
                if (!(Json.File(file) is JsonElement row) || row.Str("sessionId") != session || !(row.Num("pid") is double pid)) continue;
                var words = Win32.CommandLine((int)pid).Split(' ').Select(w => w.Trim('"')).ToList();
                string Flag(string f) { var i = words.IndexOf(f); return i >= 0 && i + 1 < words.Count ? words[i + 1] : null; }
                var parts = new List<string>();
                if (Flag("--model") is string m) parts.Add(char.ToUpper(m[0]) + m.Substring(1));
                if (Flag("--effort") is string e) parts.Add(e + " effort");
                return (row.Str("version") ?? "", string.Join(" with ", parts));
            }
            return ("", "");
        }

        // A click on a reply: bring the project's window forward, then the claude-usage extension shows
        // the terminal tab whose shell is one of `pids`.
        public static void Jump(string folder, List<int> pids)
        {
            if (pids.Count > 0) Write(Paths.In("focus.json"), JsonSerializer.Serialize(new { pids, at = Now * 1000 }));
            var args = string.IsNullOrEmpty(folder) ? "" : " \"" + folder + "\"";
            try { Process.Start(new ProcessStartInfo("cmd.exe", "/c code" + args) { CreateNoWindow = true, UseShellExecute = false }); }
            catch (Exception) { }
        }

        // Hands something to the claude-usage extension. The window that owns the terminal deletes
        // the file; if it is still there, nobody took it.
        public static void HandOff(string name, Dictionary<string, object> fields, Action<bool> done)
        {
            var path = Paths.In(name);
            fields["at"] = Now * 1000;
            try { Write(path, JsonSerializer.Serialize(fields)); }
            catch (Exception) { done(false); return; }
            var tries = 0;
            System.Windows.Threading.DispatcherTimer timer = null;
            timer = Ui.Every(0.05, () =>
            {
                var waiting = File.Exists(path);
                if (waiting && ++tries < 40) return;
                timer.Stop();
                if (waiting) try { File.Delete(path); } catch (Exception) { }
                done(!waiting);
            });
        }
    }
}

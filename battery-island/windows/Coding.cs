// Coding mode: usage stays on the notch, replies and chats open underneath it. Port of CodingView in island.swift.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Path = System.Windows.Shapes.Path;
using IOPath = System.IO.Path;

namespace Island
{
    sealed class CodingWindow : Overlay
    {
        // There is no real notch on this PC: one the size of a MacBook's is drawn.
        const double NotchW = 185, NotchH = 32, Wing = 288, Strip = NotchH - 4, ChatHeight = 440, Tallest = 420;

        // state (the Mac's `Coding` model)
        List<Limit> limits = new List<Limit>();
        List<Live> live = new List<Live>();
        readonly Dictionary<string, double> hidden = new Dictionary<string, double>();
        readonly List<Reply> replies = new List<Reply>();   // cards on screen
        readonly List<Reply> pending = new List<Reply>();   // not handled yet: a chip each once the card is gone
        readonly List<string> images = new List<string>();  // pasted pictures waiting to go with the draft
        readonly List<Sent> outbox = new List<Sent>();      // shown at once, until the transcript has it
        List<Message> messages = new List<Message>();
        Viewing viewing;
        string composing, closeFailed, armedId;
        DateTime armedUntil, heldUntil;
        (HashSet<string> known, DateTime until)? awaiting;
        bool newFailed, peeking, shut, failed, shown, hover, quitting;
        readonly HashSet<string> openRuns = new HashSet<string>();
        readonly Dictionary<string, (List<int> pids, string name, DateTime checkedAt)> known = new Dictionary<string, (List<int>, string, DateTime)>();
        DateTime readHistory;
        bool reading, returnHeld;

        // views
        readonly Grid root = new Grid();
        readonly Border shadow = Ui.Shadow();
        readonly Border body = new Border { Background = Brushes.Black, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
        readonly StackPanel content = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
        readonly Border notchTap = new Border { Background = Brushes.Transparent, VerticalAlignment = VerticalAlignment.Top, HorizontalAlignment = HorizontalAlignment.Center, Height = NotchH };
        readonly Grid top = new Grid();
        readonly StackPanel replyArea = new StackPanel();
        readonly StackPanel gridArea = new StackPanel();
        readonly Border chatArea = new Border();
        readonly Dictionary<string, string> signature = new Dictionary<string, string>();

        // chat parts
        StackPanel list, queueBox;
        ScrollViewer scroll;
        Grid welcome;
        TextBlock chatDetail, workVerb, workNote;
        StackPanel workRow;
        Border fieldHost;

        // composer
        readonly StackPanel composer = new StackPanel();
        readonly StackPanel thumbs = new StackPanel { Orientation = Orientation.Horizontal, Height = 40, Margin = new Thickness(0, 0, 0, 8) };
        readonly TextBox box = new TextBox();
        readonly TextBlock placeholder;
        readonly TextBlock openButton;
        Action onSend = () => { }, onCancel = () => { }, onSkip = () => { }, onOpen = () => { };

        readonly Spring width = new Spring(NotchW), height = new Spring(NotchH), shift = new Spring(0);
        double targetW = NotchW, targetH = NotchH;
        TimeSpan lastFrame;
        int ticks;
        readonly string inbox = Paths.In("replies"), pidFile = Paths.In("coding.pid");

        public CodingWindow()
        {
            Width = NotchW + Wing * 2 + 40;
            Height = NotchH + 40;
            Left = (SystemParameters.PrimaryScreenWidth - Width) / 2;
            Top = 0;
            Resources.Add(typeof(System.Windows.Controls.Primitives.ScrollBar), ThinScrollBar());

            var inside = new Grid();
            inside.Children.Add(content);
            inside.Children.Add(notchTap);
            body.Child = inside;
            root.Children.Add(shadow);
            root.Children.Add(body);
            Content = root;
            content.Children.Add(top);
            content.Children.Add(replyArea);
            content.Children.Add(gridArea);
            content.Children.Add(chatArea);
            notchTap.Tap(Toggle);

            box.Background = Brushes.Transparent; box.BorderThickness = new Thickness(0); box.Foreground = Brushes.White;
            box.CaretBrush = Brushes.White; box.FontFamily = Ui.Mono; box.FontSize = 12; box.AcceptsReturn = false;
            box.TextWrapping = TextWrapping.Wrap; box.MinHeight = 52; box.MaxHeight = 120; box.Padding = new Thickness(6, 8, 6, 8);
            box.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            box.PreviewKeyDown += BoxKey;
            box.TextChanged += (s, e) => { placeholder.Visibility = box.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed; Measure(); };
            box.PreviewMouseDown += (s, e) => { if (!IsActive) { TakeKeyboard(); box.Focus(); } };
            DataObject.AddPastingHandler(box, OnPaste);
            CommandManager.AddPreviewExecutedHandler(box, (s, e) =>
            {
                if (e.Command == ApplicationCommands.Paste && PasteImage()) e.Handled = true;
            });
            placeholder = Ui.Term("Reply. Return sends, Shift+Return for a new line", 12, Ui.White(0.45), false);
            placeholder.IsHitTestVisible = false; placeholder.Margin = new Thickness(11, 8, 8, 0); placeholder.VerticalAlignment = VerticalAlignment.Top;
            openButton = Ui.Text("Open", 12, Ui.Brush(Ui.Orange));
            openButton.Padding = new Thickness(8, 6, 8, 6); openButton.Background = Brushes.Transparent; openButton.VerticalAlignment = VerticalAlignment.Bottom;
            openButton.Margin = new Thickness(8, 0, 0, 0);
            openButton.Tap(() => onOpen());
            var field = new Grid();
            field.Children.Add(box);
            field.Children.Add(placeholder);
            var line = new DockPanel();
            DockPanel.SetDock(openButton, Dock.Right);
            line.Children.Add(openButton);
            line.Children.Add(Ui.Box(13, Ui.White(0.14), field));
            composer.Children.Add(thumbs);
            composer.Children.Add(line);

            shut = File.Exists(Paths.In("island-shut"));
            Deactivated += (s, e) =>
            {
                // Clicking elsewhere with nothing typed gives up on answering.
                Typing = false;
                if (box.Text.Length == 0 && images.Count == 0 && (composing != null || viewing != null)) { composing = null; viewing = null; Settle(); Render(); }
            };

            try { if (Directory.Exists(inbox)) Directory.Delete(inbox, true); } catch (Exception) { }   // nothing old
            Directory.CreateDirectory(inbox);
            File.WriteAllText(pidFile, Environment.ProcessId.ToString());

            Loaded += (s, e) =>
            {
                Tick();
                Ui.Every(0.25, Tick);
                Ui.Every(0.05, Pointer);   // click-through follows the pointer closely, so a quick click on the notch lands
                CompositionTarget.Rendering += Frame;
                Ui.After(0.15, () => { shown = true; Render(); });
            };
        }

        static Style ThinScrollBar() => (Style)XamlReader.Parse(
            "<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='ScrollBar'>" +
            "<Setter Property='Width' Value='6'/><Setter Property='MinWidth' Value='6'/><Setter Property='Template'><Setter.Value><ControlTemplate TargetType='ScrollBar'>" +
            "<Track x:Name='PART_Track' IsDirectionReversed='True'><Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType='Thumb'>" +
            "<Border CornerRadius='3' Background='#55FFFFFF'/></ControlTemplate></Thumb.Template></Thumb></Track.Thumb></Track>" +
            "</ControlTemplate></Setter.Value></Setter></Style>");

        // ---- motion and pointer

        void Frame(object sender, EventArgs e)
        {
            var now = ((RenderingEventArgs)e).RenderingTime;
            var dt = (now - lastFrame).TotalSeconds;
            if (dt <= 0) return;
            lastFrame = now;
            var moved = width.Step(dt, 0.42, 0.75) | height.Step(dt, 0.42, 0.75) | shift.Step(dt, 0.42, 0.75);
            if (moved) Shape();
        }

        void Shape()
        {
            var w = Math.Max(1, width.Value); var h = Math.Max(1, height.Value);
            var radius = shut ? 13 : targetH > Strip ? 24 : 16;
            Ui.Corners(body, w, h, 0, radius);
            shadow.Width = w; shadow.Height = h; shadow.CornerRadius = new CornerRadius(0, 0, radius, radius);
            shadow.Visibility = !shut && targetH > NotchH ? Visibility.Visible : Visibility.Hidden;
            body.RenderTransform = shadow.RenderTransform = new TranslateTransform(shift.Value, 0);
            var want = Math.Ceiling(Math.Max(h, targetH)) + 40;
            if (Math.Abs(Height - want) > 0.5) Height = want;
        }

        bool Over()
        {
            var m = Mouse();
            return Math.Abs(m.X - SystemParameters.PrimaryScreenWidth / 2 - shift.Value) <= width.Value / 2 && m.Y >= 0 && m.Y <= height.Value;
        }
        void Pointer()
        {
            if (System.Windows.Input.Mouse.LeftButton == MouseButtonState.Pressed) return;
            ClickThrough(!Over());
        }

        // Return as a system hot key, held while a reply card is up. Not while typing elsewhere.
        void HoldReturn(bool on)
        {
            if (on == returnHeld || Handle == IntPtr.Zero) return;
            returnHeld = on;
            if (on) Win32.RegisterHotKey(Handle, 1, 0x4000, 0x0D);
            else Win32.UnregisterHotKey(Handle, 1);
        }
        protected override IntPtr Hook(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (msg == 0x0312 && replies.Count > 0) { CloseReply(replies[replies.Count - 1]); Render(); handled = true; return IntPtr.Zero; }
            return base.Hook(hwnd, msg, wParam, lParam, ref handled);
        }

        // ---- clock

        void Tick()
        {
            if (quitting) return;
            if (!File.Exists(Paths.In("coding"))) { Quit(); return; }
            if (ticks % 20 == 0) Data.FreshenUsage();
            if (ticks % 20 == 0 && Json.File(Paths.In("usage.json")) is JsonElement usage)
                limits = usage.Get("limits").Items().Take(3).Select(l => new Limit { Kind = l.Str("kind"), Percent = l.Num("percent") ?? 0, ResetsAt = l.Num("resetsAt") }).ToList();
            if (ticks % 4 == 0) { ReadLive(); RefreshHistory(); }
            ticks++;
            Collect();
            MarkSeen();
            hover = Over();
            var idle = Win32.IdleSeconds();
            var gaming = Win32.GameOnScreen();
            Visibility = gaming ? Visibility.Hidden : Visibility.Visible;
            HoldReturn(!gaming && (hover || idle > 2) && !shut && replies.Count > 0 && composing == null && viewing == null);
            Render();
        }

        void Quit()
        {
            quitting = true;
            HoldReturn(false);
            composing = null; viewing = null; replies.Clear(); shown = false;
            Render();
            Ui.After(0.5, () =>
            {
                try { File.Delete(pidFile); } catch (Exception) { }
                Application.Current.Shutdown();
            });
        }

        // Every open session: busy or idle from Claude Code's own list, the detail from bling/status.py.
        void ReadLive()
        {
            var folder = IOPath.Combine(Paths.Home, ".claude", "sessions");
            var running = new List<JsonElement>();
            if (Directory.Exists(folder))
                foreach (var file in Directory.GetFiles(folder, "*.json"))
                    if (Json.File(file) is JsonElement s && s.Str("kind") == "interactive" && s.Num("pid") is double pid && Win32.Alive((int)pid)) running.Add(s);
            live = running.OrderBy(s => s.Num("startedAt") ?? 0).Select(s =>
            {
                var id = s.Str("sessionId");
                var cwd = s.Str("cwd") ?? "";
                var path = Data.TranscriptPath(cwd, id);
                var info = known.TryGetValue(id, out var k) ? k : (Win32.Ancestry((int)s.Num("pid")), "", DateTime.MinValue);
                if ((DateTime.Now - info.Item3).TotalSeconds > 15) info = (info.Item1, Data.Title(path) ?? info.Item2, DateTime.Now);
                known[id] = info;
                var hook = Json.File(Paths.In("status", id + ".json"));
                var replied = pending.FirstOrDefault(p => p.Id == id)?.Arrived;
                var over = replied is DateTime r && (s.Num("statusUpdatedAt") ?? 0) / 1000 < new DateTimeOffset(r).ToUnixTimeMilliseconds() / 1000.0 && (DateTime.Now - r).TotalSeconds < 10;
                var status = s.Str("status");
                var hookWaiting = hook?.Str("state") == "waiting";
                var state = status == "busy" && !over ? (hookWaiting ? "waiting" : "working") : status == "waiting" ? "waiting" : "idle";
                var detail = state == "idle" ? "Idle" : state == "waiting" ? (hookWaiting ? hook?.Str("detail") : "Needs you") : hook?.Str("detail") ?? "Thinking";
                return new Live
                {
                    Id = id, State = state, Detail = detail, Folder = cwd, Pids = info.Item1, Transcript = path,
                    Name = info.Item2.Length > 0 ? info.Item2 : hook?.Str("name") ?? "New chat",
                    At = (s.Num("statusUpdatedAt") ?? s.Num("startedAt") ?? 0) / 1000
                };
            }).ToList();
            foreach (var h in hidden.Where(h => live.Any(l => l.Id == h.Key && l.At > h.Value + 1)).Select(h => h.Key).ToList()) hidden.Remove(h);
            if (awaiting is var (ids, until))
            {
                var fresh = live.FirstOrDefault(l => !ids.Contains(l.Id));
                if (fresh != null) { awaiting = null; Show(new Viewing { Id = fresh.Id, Name = fresh.Name, Folder = fresh.Folder, Pids = fresh.Pids, Transcript = fresh.Transcript }); }
                else if (until < DateTime.Now) awaiting = null;
            }
            // A new turn started after the reply: that reply has been answered.
            pending.RemoveAll(p => live.Any(l => l.Id == p.Id && l.State == "working" && l.At > new DateTimeOffset(p.Arrived).ToUnixTimeMilliseconds() / 1000.0 + 2));
        }

        async void RefreshHistory()
        {
            var session = viewing;
            if (session == null || reading || !File.Exists(session.Transcript)) return;
            var changed = File.GetLastWriteTimeUtc(session.Transcript);
            if (changed == readHistory) return;
            readHistory = changed;
            reading = true;
            try
            {
                var read = await Task.Run(() => Data.History(session.Transcript));
                if (viewing?.Id == session.Id)
                {
                    messages = read;
                    outbox.RemoveAll(s => s.Session == session.Id && Data.Copies(s.Text, read) > s.Before);
                    Render();
                }
            }
            catch (Exception) { }
            finally { reading = false; }
        }

        // The claude-usage extension says which terminal is in front. 2s of that counts as handled.
        void MarkSeen()
        {
            if (pending.Count == 0 || !(Json.File(Paths.In("looking.json")) is JsonElement look)) return;
            if (!(look.Num("pid") is double pid) || !(look.Num("since") is double since) || !(look.Num("at") is double at)) return;
            if (Data.Now - at / 1000 > 3) return;   // stale: VS Code is not in front
            pending.RemoveAll(r => r.Pids.Contains((int)pid) && Data.Now - Math.Max(since / 1000, new DateTimeOffset(r.Arrived).ToUnixTimeMilliseconds() / 1000.0) >= 2);
        }

        // Replies dropped by bling/on_stop.py. A session replaces its own row; 3 rows at most, 6s each.
        void Collect()
        {
            foreach (var path in Directory.Exists(inbox) ? Directory.GetFiles(inbox, "*.json").OrderBy(p => p).ToArray() : new string[0])
            {
                if (!(Json.File(path) is JsonElement j) || j.Str("id") == null) continue;
                try { File.Delete(path); } catch (Exception) { continue; }
                var reply = new Reply
                {
                    Id = j.Str("id"), Title = j.Str("title") ?? "", Text = j.Str("text") ?? "", Folder = j.Str("folder") ?? "",
                    Name = j.Str("name"), Transcript = j.Str("transcript"), Pids = j.Ints("pids"),
                    Until = DateTime.Now.AddSeconds(6), Arrived = DateTime.Now
                };
                pending.RemoveAll(p => p.Id == reply.Id);
                pending.Add(reply);
                hidden.Remove(reply.Id);
                if (pending.Count > 12) pending.RemoveAt(0);
                if (shut) { shut = false; peeking = true; }
                replies.RemoveAll(r => r.Id == reply.Id);
                if (viewing?.Id != reply.Id) replies.Add(reply);   // already reading it
                if (replies.Count > 3) { var i = replies.FindIndex(r => r.Id != composing); if (i >= 0) replies.RemoveAt(i); }
                if (!reply.Title.StartsWith("CODEX"))
                {
                    // Draw the finished turn first, then sound once it has slid in.
                    ReadLive();
                    RefreshHistory();
                    Ui.After(0.4, () => Win32.Play(Sounds.Reply(reply.Title)));
                }
            }
            // Rows stay while the pointer is on them or an answer is being typed, and 3s after.
            if (hover || composing != null) heldUntil = DateTime.Now.AddSeconds(3);
            if (DateTime.Now > heldUntil) replies.RemoveAll(r => r.Until < DateTime.Now);
            if (peeking && replies.Count == 0 && viewing == null && !hover && DateTime.Now > heldUntil) { peeking = false; shut = true; }
        }

        // ---- actions

        void Toggle()
        {
            peeking = false;   // first: closing the chat must not hide it a second time
            if (!shut && viewing != null) CloseChat();
            composing = null;
            shut = !shut;
            var flag = Paths.In("island-shut");
            if (shut) File.WriteAllText(flag, ""); else File.Delete(flag);
            Render();
        }

        void ClearDraft() { box.Text = ""; images.Clear(); failed = false; DrawThumbs(); }

        void Show(Viewing session)
        {
            composing = null;
            ClearDraft();
            messages = new List<Message>();
            readHistory = default;
            replies.RemoveAll(r => r.Id == session.Id);
            viewing = session;
            signature.Remove("chat");
            RefreshHistory();
            TakeKeyboard();
            Render();
            Ui.After(0.1, () => box.Focus());
        }

        void CloseChat()
        {
            viewing = null;
            ClearDraft();
            GiveKeyboard();
            Settle();
            Render();
        }

        // Opened only for a reply: once it is read, closed or answered, hide again right away.
        void Settle() { if (peeking && replies.Count == 0 && viewing == null) { peeking = false; shut = true; } }

        void CloseReply(Reply reply)
        {
            if (composing == reply.Id) composing = null;
            replies.RemoveAll(r => r.Id == reply.Id);
            pending.RemoveAll(r => r.Id == reply.Id);
            Settle();
        }

        void Open(Reply reply) { Data.Jump(reply.Folder, reply.Pids); CloseReply(reply); GiveKeyboard(); Render(); }

        void Answer(Reply reply)
        {
            if (reply.Pids.Count == 0) { Open(reply); return; }
            if (composing != reply.Id) ClearDraft();
            if (replies.All(r => r.Id != reply.Id)) replies.Add(reply);
            viewing = null;
            composing = reply.Id;
            TakeKeyboard();
            Render();
            Ui.After(0.1, () => box.Focus());
        }

        void Send(Reply to, string text, List<string> pictures, Action<bool> done) =>
            Data.HandOff("send-" + (long)(Data.Now * 1000) + ".json",
                new Dictionary<string, object> { { "pids", to.Pids }, { "text", text }, { "images", pictures } }, done);

        void Restore(string text, List<string> pictures)
        {
            if (box.Text.Length == 0) { box.Text = text; images.Clear(); images.AddRange(pictures); DrawThumbs(); }
            failed = true;
        }

        void SendReply(Reply reply)
        {
            var text = box.Text.Trim();
            var pictures = images.ToList();
            if (text.Length == 0 && pictures.Count == 0) { CloseReply(reply); GiveKeyboard(); Render(); return; }   // Return on an empty box: done with it
            ClearDraft();
            Send(reply, text, pictures, sent =>
            {
                if (sent) { CloseReply(reply); GiveKeyboard(); }
                else Restore(text, pictures);
                Render();
            });
        }

        void SendChat()
        {
            var session = viewing;
            if (session == null) return;
            var text = box.Text.Trim();
            var pictures = images.ToList();
            if (text.Length == 0 && pictures.Count == 0) return;
            ClearDraft();
            var echo = new Sent { Session = session.Id, Text = text, Before = Data.Copies(text, messages) };
            outbox.Add(echo);
            Render();
            Send(new Reply { Id = session.Id, Folder = session.Folder, Pids = session.Pids }, text, pictures, sent =>
            {
                if (sent) { pending.RemoveAll(p => p.Id == session.Id); if (peeking) CloseChat(); }   // its working chip takes over
                else { outbox.Remove(echo); Restore(text, pictures); }
                Render();
            });
        }

        // Esc in the terminal: Claude drops what it is doing and takes the queued messages.
        void Skip()
        {
            if (viewing == null || !live.Any(l => l.Id == viewing.Id && l.State == "working")) return;
            Data.HandOff("interrupt.json", new Dictionary<string, object> { { "pids", viewing.Pids } }, sent => { if (!sent) { failed = true; Render(); } });
        }

        void NewSession()
        {
            newFailed = false;
            awaiting = (new HashSet<string>(live.Select(l => l.Id)), DateTime.Now.AddSeconds(20));
            Data.HandOff("new.json", new Dictionary<string, object>(), taken => { if (!taken) { awaiting = null; newFailed = true; Expire(() => newFailed = false); } Render(); });
        }

        // A "Reload VS Code first" notice leaves by itself, so it cannot outlive the reload.
        void Expire(Action clear)
        {
            System.Windows.Threading.DispatcherTimer timer = null;
            timer = Ui.Every(5, () => { timer.Stop(); clear(); Render(); });
        }

        // × on a session's chip closes its terminal, on the second press. Other chips are just dismissed.
        void End(Chip chip)
        {
            if (chip.Live == null) { if (chip.Reply != null) CloseReply(chip.Reply); Render(); return; }
            closeFailed = null;
            if (!(armedId == chip.Id && armedUntil > DateTime.Now)) { armedId = chip.Id; armedUntil = DateTime.Now.AddSeconds(3); Render(); return; }
            armedId = null;
            Data.HandOff("close.json", new Dictionary<string, object> { { "pids", chip.Live.Pids } }, closed =>
            {
                if (!closed) { closeFailed = chip.Id; Expire(() => closeFailed = null); Render(); return; }
                if (viewing?.Id == chip.Id) CloseChat();
                if (chip.Reply != null) CloseReply(chip.Reply);
                hidden[chip.Id] = Data.Now;   // gone before the next read of the list
                Render();
            });
        }

        // One chip per open session, oldest first so they stay put. Replies from anything else (Codex) follow.
        List<Chip> Chips()
        {
            string Done(Reply r) => r.Title.StartsWith("QUESTION") ? "Asked you something" : r.Title.StartsWith("HEADS") ? "Done, check it" : "Done";
            var out_ = live.Select(l =>
            {
                var reply = l.State == "idle" ? pending.FirstOrDefault(p => p.Id == l.Id) : null;
                return new Chip
                {
                    Id = l.Id, Name = l.Name, Status = reply != null ? Done(reply) : l.Detail,
                    Color = reply != null ? Ui.Green : l.State == "waiting" ? Ui.Amber : l.State == "working" ? Ui.Orange : Color.FromArgb(77, 255, 255, 255),
                    Busy = l.State == "working", Reply = reply, Live = l
                };
            }).ToList();
            out_.AddRange(pending.Where(p => live.All(l => l.Id != p.Id))
                .Select(r => new Chip { Id = r.Id, Name = r.Name ?? "Session", Status = Done(r), Color = Ui.Green, Reply = r }));
            foreach (var chip in out_)
            {
                var asking = armedId == chip.Id && armedUntil > DateTime.Now;
                if (!asking && closeFailed != chip.Id) continue;
                chip.Status = asking ? "× again to close" : "Reload VS Code first"; chip.Color = Ui.Red; chip.Busy = false;
            }
            return out_.Where(c => !hidden.ContainsKey(c.Id)).Take(12).ToList();
        }

        // ---- drawing

        // Rebuild a section only when what it shows has changed, so hovering, scrolling and typing survive the clock.
        bool Changed(string key, string value)
        {
            if (signature.TryGetValue(key, out var old) && old == value) return false;
            signature[key] = value;
            return true;
        }

        static void Detach(FrameworkElement e)
        {
            if (e.Parent is Panel p) p.Children.Remove(e);
            else if (e.Parent is Decorator d) d.Child = null;
        }

        void Render()
        {
            var chips = Chips();
            var dropped = shown && !shut;
            var gridShown = dropped && (chips.Count > 0 || newFailed);
            var pinned = dropped && chips.Count > 0;   // with the pills showing, a reply hangs under them and points at its own
            targetW = !shown ? NotchW : shut ? NotchW + (chips.Count == 0 ? 40 : 80) : NotchW + Wing * 2;
            content.Width = targetW;

            DrawTop(chips);

            var open = shown && !shut;
            var replySig = open ? string.Join("|", replies.Select(r => r.Id + r.Arrived.Ticks)) + composing + pinned + string.Join(",", chips.Select(c => c.Id)) : "";
            var rebuildReplies = Changed("replies", replySig);
            if (rebuildReplies)
            {
                if (composing != null) Detach(composer);
                replyArea.Children.Clear();
            }
            var gridSig = (gridShown ? string.Join("|", chips.Select(c => c.Id + c.Name + c.Status + c.Color + c.Busy)) : "-") + gridShown + newFailed
                + viewing?.Id + string.Join(",", replies.Select(r => r.Id));
            var rebuildGrid = Changed("grid", gridSig);

            // replies live above the strip's chips when there are none, and under them when there are
            var home = pinned ? gridArea : replyArea;
            if (rebuildGrid || rebuildReplies)
            {
                if (composing != null) Detach(composer);
                gridArea.Children.Clear();
                replyArea.Children.Clear();
                if (gridShown) gridArea.Children.Add(Grid_(chips));
                if (open && replies.Count > 0)
                {
                    var rows = new StackPanel { Margin = new Thickness(0, pinned ? 4 : 0, 0, 8) };
                    foreach (var reply in replies) rows.Children.Add(Row(reply, chips, pinned));
                    home.Children.Add(rows);
                    if (composing != null) Ui.After(0.05, () => { if (composing != null && IsActive) box.Focus(); });
                }
            }

            DrawChat(open);
            Measure();
        }

        void Measure()
        {
            content.Measure(new Size(targetW, double.PositiveInfinity));
            var tall = !shown || shut ? NotchH : Math.Max(Strip, content.DesiredSize.Height);
            targetH = tall;
            width.Target = targetW;
            height.Target = tall;
            shift.Target = shown && shut && Chips().Count == 0 ? -20 : 0;   // no right ear, so the black sits off centre
            notchTap.Width = shut ? targetW : NotchW;
            Shape();
        }

        void DrawTop(List<Chip> chips)
        {
            var session = limits.FirstOrDefault(l => l.Kind == "session");
            var weekly = limits.FirstOrDefault(l => l.Kind == "weekly_all");
            var ears = shown && shut;
            var clock = DateTime.Now.ToString("ddd MMM d h:mm:ss", CultureInfo.InvariantCulture);
            var battery = Power.Has ? Power.Percent + " " + Power.OnAC : "";
            var sig = ears ? "ears" + string.Join(",", chips.Take(4).Select(c => c.Busy ? Ui.Orange : c.Color))
                : clock + Used(session) + Countdown(session) + Used(weekly) + battery + (chips.Count == 0) + shown;
            if (!Changed("top", sig)) return;
            top.Children.Clear();
            top.Height = ears ? NotchH : Strip;
            top.Width = targetW;
            top.Opacity = shown ? 1 : 0;
            if (ears)
            {
                var logo = Ui.Logo(false, 14);
                logo.HorizontalAlignment = HorizontalAlignment.Left; logo.Margin = new Thickness(13, 0, 0, 0);
                top.Children.Add(logo);
                if (chips.Count > 0)
                {
                    var dots = Ui.Row(3, chips.Take(4).Select(c => (UIElement)Ui.Dot(6, c.Busy ? Ui.Orange : c.Color)).ToArray());
                    var slot = new Grid { Width = 40, HorizontalAlignment = HorizontalAlignment.Right };
                    dots.HorizontalAlignment = HorizontalAlignment.Center;
                    slot.Children.Add(dots);
                    top.Children.Add(slot);
                }
                return;
            }
            var time = Ui.Text(clock, 12, Brushes.White);
            var left = Ui.Row(6, Ui.Logo(false, 14), Meter(Countdown(session), session, true), time);
            time.Margin = new Thickness(10, 0, 0, 0);
            left.HorizontalAlignment = HorizontalAlignment.Left; left.Margin = new Thickness(16, 0, 0, 0);
            var right = Ui.Row(10, chips.Count == 0 ? Ui.Circled("plus", NewSession, 22, 10, Ui.Brush(Ui.Orange), 0.12) : null,
                Meter("Weekly Limit", weekly, false), Power.Has ? Battery() : null);
            right.HorizontalAlignment = HorizontalAlignment.Right; right.Margin = new Thickness(0, 0, 16, 0);
            top.Children.Add(left);
            top.Children.Add(right);
        }

        // A window that has already reset reads 0 until the next fetch.
        static double? Used(Limit l) => l == null ? (double?)null : l.ResetsAt is double r && r / 1000 < Data.Now ? 0 : l.Percent;
        static string Countdown(Limit l)
        {
            if (l?.ResetsAt is double r)
            {
                var s = (int)(r / 1000 - Data.Now);
                if (s > 0)
                {
                    int d = s / 86400, h = s % 86400 / 3600, m = s % 3600 / 60;
                    return d > 0 ? d + "d " + h + "h" : h > 0 ? h + "h " + m + "m" : m + "m";
                }
            }
            return "5h";   // not started or already reset: a full window
        }

        FrameworkElement Meter(string name, Limit limit, bool bar)
        {
            var p = Used(limit);
            FrameworkElement meter = null;
            if (bar)
            {
                var g = new Grid { Width = 28, Height = 4, VerticalAlignment = VerticalAlignment.Center };
                g.Children.Add(Ui.Box(2, Ui.White(0.18)));
                var v = p ?? 0;
                if (v > 0)
                {
                    var fill = Ui.Box(2, Ui.Brush(v >= 90 ? Ui.Red : v >= 70 ? Ui.Amber : Ui.Orange));
                    fill.Width = Math.Max(4, 28 * Math.Min(1, v / 100)); fill.HorizontalAlignment = HorizontalAlignment.Left;
                    g.Children.Add(fill);
                }
                meter = g;
            }
            return Ui.Row(6, Ui.Text(name, 12, Brushes.White), Ui.Text(p is double x ? Math.Round(x) + "%" : "--", 12, Brushes.White), meter);
        }

        FrameworkElement Battery()
        {
            var level = Power.Percent; var charging = Power.OnAC;
            var tint = charging ? Ui.Green : level <= 20 ? Ui.Red : Colors.White;
            var cell = new Grid { Width = 22, Height = 11, VerticalAlignment = VerticalAlignment.Center };
            cell.Children.Add(new Border { CornerRadius = new CornerRadius(3), BorderBrush = Ui.White(0.4), BorderThickness = new Thickness(1) });
            var fill = Ui.Box(1.5, Ui.Brush(tint));
            fill.Width = Math.Max(2, 18 * level / 100.0); fill.HorizontalAlignment = HorizontalAlignment.Left; fill.Margin = new Thickness(2);
            cell.Children.Add(fill);
            var nub = Ui.Box(1, Ui.White(0.4)); nub.Width = 2; nub.Height = 4; nub.VerticalAlignment = VerticalAlignment.Center;
            return Ui.Row(4, charging ? Ui.Icon("bolt", 10, Ui.Brush(tint)) : null, Ui.Text(level + "%", 12, Brushes.White), Ui.Row(1, cell, nub));
        }

        FrameworkElement Grid_(List<Chip> chips)
        {
            var cell = Math.Floor((targetW - 56) / 4);
            var wrap = new WrapPanel { Margin = new Thickness(16, 4, 8, 4), Width = targetW - 24, HorizontalAlignment = HorizontalAlignment.Left };
            foreach (var chip in chips)
            {
                var c = chip;
                FrameworkElement mark = c.Busy ? new Spinner(10, Ui.Orange) : (FrameworkElement)new Grid { Width = 12, Children = { Ui.Dot(7, c.Color) } };
                var name = Ui.Text(c.Name, 12, Brushes.White);
                var status = Ui.Text(c.Status ?? "", 11, Ui.White(0.6), FontWeights.Medium);
                var words = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Width = cell - 12 - 12 - 8 - 28 };
                words.Children.Add(name); words.Children.Add(status);
                var left = Ui.Row(8, mark, words);
                left.Margin = new Thickness(12, 0, 0, 0);
                var open = new Grid { Background = Brushes.Transparent, Width = cell - 28 };
                open.Children.Add(left);
                open.Tap(() =>
                {
                    var view = new Viewing
                    {
                        Id = c.Id, Name = c.Name, Folder = c.Reply?.Folder ?? c.Live?.Folder ?? "",
                        Pids = c.Live?.Pids ?? c.Reply?.Pids ?? new List<int>(), Transcript = c.Reply?.Transcript ?? c.Live?.Transcript ?? ""
                    };
                    if (viewing?.Id == view.Id) CloseChat(); else Show(view);
                });
                var close = new Grid { Width = 28, Height = 28, Background = Brushes.Transparent };
                close.Children.Add(Ui.Icon("xmark", 8, Ui.White(0.6)));
                close.Tap(() => End(c));
                var pill = Ui.Box(13, Ui.White(viewing?.Id == c.Id ? 0.28 : 0.12), Ui.Row(0, open, close));
                pill.Width = cell; pill.Height = 40; pill.Margin = new Thickness(0, 0, 8, 8);
                if (replies.Any(r => r.Id == c.Id)) { pill.BorderBrush = Ui.Brush(c.Color); pill.BorderThickness = new Thickness(1.5); }
                wrap.Children.Add(pill);
            }
            // The square + that follows the last card.
            var plus = Ui.Row(8, Ui.Icon("plus", 13, Ui.Brush(Ui.Orange)), newFailed ? Ui.Text("Reload VS Code first", 11, Ui.Brush(Ui.Orange)) : null);
            plus.HorizontalAlignment = HorizontalAlignment.Center;
            var tile = Ui.Box(13, Ui.White(0.12), plus);
            tile.MinWidth = 40; tile.Height = 40; tile.Padding = new Thickness(newFailed ? 12 : 0, 0, newFailed ? 12 : 0, 0);
            tile.Margin = new Thickness(0, 0, 8, 8); tile.ToolTip = "New session";
            wrap.Children.Add(tile.Tap(NewSession));
            return wrap;
        }

        FrameworkElement Row(Reply reply, List<Chip> chips, bool pinned)
        {
            var r = reply;
            var logo = Ui.Logo(r.Title.StartsWith("CODEX"), 18);
            logo.VerticalAlignment = VerticalAlignment.Top;
            var words = new StackPanel();
            words.Children.Add(Ui.Text(Data.Heading(r.Title), 13, Brushes.White));
            var said = Ui.Term("", 12, Ui.White(0.82));
            Ui.Styled(said, r.Text, Ui.White(0.82));
            said.MaxHeight = Tallest; said.TextTrimming = TextTrimming.CharacterEllipsis; said.Margin = new Thickness(0, 6, 0, 0);
            words.Children.Add(said);
            var done = Ui.Circled("check", () => { var typing = composing == r.Id; CloseReply(r); if (typing) GiveKeyboard(); Render(); });
            done.VerticalAlignment = VerticalAlignment.Top;
            var line = new DockPanel { Background = Brushes.Transparent };
            DockPanel.SetDock(logo, Dock.Left); DockPanel.SetDock(done, Dock.Right);
            line.Children.Add(logo); line.Children.Add(done);
            words.Margin = new Thickness(10, 0, 10, 0);
            line.Children.Add(words);
            line.Margin = new Thickness(pinned ? 32 : 16, pinned ? 24 : 12, pinned ? 32 : 16, pinned ? 16 : 10);
            line.Tap(() => Answer(r));

            var stack = new StackPanel();
            stack.Children.Add(line);
            if (composing == r.Id)
            {
                Detach(composer);
                onSend = () => SendReply(r); onCancel = () => { composing = null; GiveKeyboard(); Render(); };
                onSkip = () => { }; onOpen = () => Open(r);
                openButton.Visibility = Visibility.Visible;
                composer.Margin = new Thickness(pinned ? 32 : 16, 0, pinned ? 32 : 16, pinned ? 16 : 8);
                stack.Children.Add(composer);
            }

            var grid = new Grid { Width = targetW };
            if (pinned)
            {
                grid.Children.Add(Ui.Box(13, Ui.White(0.09)).With(16, 8, 16, 0));
                var i = chips.FindIndex(c => c.Id == r.Id);
                if (i >= 0)
                {
                    var cell = Math.Floor((targetW - 56) / 4);
                    grid.Children.Add(new Path
                    {
                        Data = Geometry.Parse("M0,8 L8,0 L16,8 Z"), Fill = Ui.White(0.09),
                        HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top,
                        Margin = new Thickness(16 + (i % 4) * (cell + 8) + cell / 2 - 8, 0, 0, 0)
                    });
                }
            }
            grid.Children.Add(stack);
            return grid;
        }

        // ---- chat

        void DrawChat(bool open)
        {
            var session = open ? viewing : null;
            if (session == null)
            {
                if (chatArea.Child != null) { Detach(composer); chatArea.Child = null; }
                chatArea.Height = 0;
                signature.Remove("chat");
                return;
            }
            if (Changed("chat", session.Id + targetW)) BuildChat(session);

            var waiting = live.FirstOrDefault(l => l.Id == session.Id && l.State == "waiting");
            var working = live.FirstOrDefault(l => l.Id == session.Id && l.State == "working");
            chatDetail.Text = waiting?.Detail ?? "";

            var mine = outbox.Where(s => s.Session == session.Id).ToList();
            var sig = string.Join("|", messages.Select(m => m.Id + m.Text.Length)) + mine.Count + (working != null) + string.Join(",", openRuns);
            if (Changed("messages", sig)) DrawMessages(session, mine, working != null);

            workRow.Visibility = working != null ? Visibility.Visible : Visibility.Collapsed;
            if (working != null)
            {
                // As the terminal puts it: verb, then time, tokens and what it is on.
                var turn = Data.TurnSoFar(session.Transcript);
                var start = turn.start ?? working.At;
                string[] verbs = { "Spelunking", "Churning", "Brewing", "Cogitating", "Baking", "Cooking", "Crunching", "Clauding" };
                workVerb.Text = verbs[(int)((long)start % verbs.Length)] + "…";
                workNote.Text = Data.WorkingNote(Math.Max(0, (int)(Data.Now - start)), turn.tokens, working.Detail);
            }

            var queued = messages.Where(m => m.Kind == Kind.Queued).ToList();
            if (Changed("queue", string.Join("|", queued.Select(q => q.Text)) + (working != null))) DrawQueue(queued, working != null);

            // Typed text plus Return into a permission prompt would answer it, so no box while one is up.
            var blocked = waiting != null || session.Pids.Count == 0;
            if (blocked)
            {
                if (!(fieldHost.Child is TextBlock))
                {
                    var note = Ui.Text("Answer this one in the terminal", 12, Ui.White(0.6), FontWeights.Medium);
                    note.HorizontalAlignment = HorizontalAlignment.Center; note.Height = 20;
                    Detach(composer);
                    fieldHost.Child = note;
                }
            }
            else if (fieldHost.Child != composer)
            {
                Detach(composer);
                onSend = SendChat; onCancel = CloseChat; onSkip = Skip; onOpen = () => { };
                openButton.Visibility = Visibility.Collapsed;
                composer.Margin = new Thickness(0);
                fieldHost.Child = composer;
            }
            placeholder.Text = failed ? "Not sent. Reload the VS Code window" : "Reply. Return sends, Shift+Return for a new line";
        }

        void BuildChat(Viewing session)
        {
            Detach(composer);
            signature.Remove("messages"); signature.Remove("queue");
            openRuns.Clear();
            var panel = new DockPanel { Margin = new Thickness(16, 8, 16, 16) };

            var header = new DockPanel { Margin = new Thickness(0, 0, 0, 8) };
            var close = Ui.Circled("xmark", CloseChat);
            var jump = Ui.Text("Open", 12, Ui.Brush(Ui.Orange));
            jump.Background = Brushes.Transparent; jump.Margin = new Thickness(8, 0, 8, 0);
            jump.Tap(() => { Data.Jump(session.Folder, session.Pids); CloseChat(); });
            DockPanel.SetDock(close, Dock.Right); DockPanel.SetDock(jump, Dock.Right);
            header.Children.Add(close); header.Children.Add(jump);
            var name = Ui.Text(session.Name, 13, Brushes.White);
            name.MaxWidth = 420;
            chatDetail = Ui.Text("", 11, Ui.Brush(Ui.Amber), FontWeights.Medium);
            header.Children.Add(Ui.Row(8, name, chatDetail));
            DockPanel.SetDock(header, Dock.Top);
            panel.Children.Add(header);

            fieldHost = new Border { Margin = new Thickness(0, 8, 0, 0) };
            DockPanel.SetDock(fieldHost, Dock.Bottom);
            panel.Children.Add(fieldHost);
            queueBox = new StackPanel { HorizontalAlignment = HorizontalAlignment.Right };
            DockPanel.SetDock(queueBox, Dock.Bottom);
            panel.Children.Add(queueBox);
            workVerb = Ui.Term("", 12, Ui.Brush(Ui.Lavender), false);
            workNote = Ui.Term("", 12, Ui.Brush(Ui.Lavender), false);
            workNote.MaxWidth = 520;
            workRow = Ui.Row(8, new Spinner(12, Ui.Lavender), workVerb, workNote);
            workRow.Height = 20; workRow.Margin = new Thickness(0, 8, 0, 0);
            DockPanel.SetDock(workRow, Dock.Bottom);
            panel.Children.Add(workRow);

            list = new StackPanel { Margin = new Thickness(0, 0, 12, 0) };   // clear of the scrollbar
            scroll = new ScrollViewer { Content = list, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false };
            welcome = new Grid { IsHitTestVisible = false };
            welcome.Children.Add(Welcome(session));
            var middle = new Grid();
            middle.Children.Add(scroll); middle.Children.Add(welcome);
            panel.Children.Add(middle);

            chatArea.Child = panel;
            chatArea.Height = ChatHeight;
        }

        void DrawMessages(Viewing session, List<Sent> mine, bool working)
        {
            var atEnd = scroll.VerticalOffset >= scroll.ScrollableHeight - 30;
            var first = list.Children.Count == 0;
            list.Children.Clear();
            var all = Data.Folded(messages);
            var runs = all.Skip(Math.Max(0, all.Count - 80)).ToList();
            foreach (var run in runs)
            {
                var view = run.Tools ? ToolRun(run, working && run == runs[runs.Count - 1]) : Said(run.Messages[0]);
                view.Margin = new Thickness(0, 0, 0, 8);
                list.Children.Add(view);
            }
            foreach (var sent in mine)
            {
                var view = Said(new Message { Id = "sent", Kind = Kind.Me, Text = sent.Text.Length == 0 ? "Image" : sent.Text });
                view.Opacity = 0.6; view.Margin = new Thickness(0, 0, 0, 8);
                list.Children.Add(view);
            }
            welcome.Visibility = messages.Count == 0 && mine.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            if (atEnd || first || mine.Count > 0) { scroll.UpdateLayout(); scroll.ScrollToEnd(); }
        }

        void DrawQueue(List<Message> queued, bool working)
        {
            queueBox.Children.Clear();
            queueBox.Margin = new Thickness(0, queued.Count > 0 ? 8 : 0, 0, 0);
            if (queued.Count == 0) return;
            var label = Ui.Text(queued.Count > 3 ? "Queued next, " + (queued.Count - 3) + " more below these" : "Queued next", 11, Ui.White(0.6));
            FrameworkElement now = null;
            if (working)
            {
                var text = Ui.Text("Send now?  Ctrl+C", 11, Brushes.Black);
                text.Margin = new Thickness(12, 0, 12, 0);
                var b = Ui.Box(12, Ui.Brush(Ui.Orange), text);
                b.Height = 24;
                now = b.Tap(Skip);
            }
            var head = Ui.Row(8, label, now);
            head.HorizontalAlignment = HorizontalAlignment.Right;
            queueBox.Children.Add(head);
            foreach (var m in queued.Take(3))
            {
                var text = Ui.Term(m.Text.Replace('\n', ' '), 11, Ui.White(0.7), false);
                text.Margin = new Thickness(12, 0, 12, 0); text.MaxWidth = 600;
                var pill = new Grid { Height = 24, Margin = new Thickness(0, 4, 0, 0), HorizontalAlignment = HorizontalAlignment.Right };
                pill.Children.Add(new Rectangle { RadiusX = 12, RadiusY = 12, Stroke = Ui.White(0.3), StrokeThickness = 1, StrokeDashArray = new DoubleCollection { 4, 4 } });
                pill.Children.Add(text);
                queueBox.Children.Add(pill);
            }
        }

        FrameworkElement Welcome(Viewing session)
        {
            var info = Data.Info(session.Id);
            var mascot = new Canvas { Width = 62, Height = 34, VerticalAlignment = VerticalAlignment.Center };
            void Block(double x, double y, double w, double h, Color c)
            {
                var r = new Rectangle { Width = w / 2, Height = h / 2, Fill = Ui.Brush(c) };
                Canvas.SetLeft(r, x / 2); Canvas.SetTop(r, y / 2);
                mascot.Children.Add(r);
            }
            Block(14, 0, 96, 54, Ui.Orange); Block(0, 29, 124, 12, Ui.Orange);
            foreach (var x in new[] { 14.0, 30, 86, 102 }) Block(x, 54, 8, 14, Ui.Orange);
            foreach (var x in new[] { 30.0, 86 }) Block(x, 13, 8, 13, Colors.Black);
            var words = new StackPanel();
            var head = Ui.Term("", 11, Ui.White(0.65), false);
            head.Inlines.Add(new Run("Claude Code ") { FontWeight = FontWeights.Bold, Foreground = Brushes.White });
            head.Inlines.Add(new Run(info.version.Length == 0 ? "" : "v" + info.version));
            words.Children.Add(head);
            if (info.model.Length > 0) words.Children.Add(Ui.Term(info.model, 11, Ui.White(0.65), false).With(0, 4));
            var folder = session.Folder.StartsWith(Paths.Home, StringComparison.OrdinalIgnoreCase) ? "~" + session.Folder.Substring(Paths.Home.Length) : session.Folder;
            var path = Ui.Term(folder, 11, Ui.White(0.65), false);
            path.MaxWidth = 500;
            words.Children.Add(path.With(0, 4));
            var row = Ui.Row(16, mascot, words);
            row.HorizontalAlignment = HorizontalAlignment.Center; row.VerticalAlignment = VerticalAlignment.Center;
            return row;
        }

        // ---- messages

        static TextBlock Copyable(TextBlock block, string text)
        {
            var item = new MenuItem { Header = "Copy" };
            item.Click += (s, e) => { try { Clipboard.SetText(text); } catch (Exception) { } };
            block.ContextMenu = new ContextMenu { Items = { item } };
            return block;
        }
        static TextBlock Prose(string text, Brush color)
        {
            var t = Ui.Term("", 12, color);
            Ui.Styled(t, text, color);
            return Copyable(t, text);
        }
        static TextBlock Mono(string text, double opacity) => Copyable(Ui.Term(text, 11, Ui.White(opacity)), text);

        static DockPanel Marked(FrameworkElement mark, FrameworkElement body, double gap = 8)
        {
            var d = new DockPanel();
            mark.VerticalAlignment = VerticalAlignment.Top;
            DockPanel.SetDock(mark, Dock.Left);
            body.Margin = new Thickness(gap, 0, 0, 0);
            d.Children.Add(mark); d.Children.Add(body);
            return d;
        }

        FrameworkElement Said(Message m)
        {
            switch (m.Kind)
            {
                case Kind.Me:
                case Kind.Read:
                {
                    var text = Ui.Term("", 12, Brushes.White);
                    Tagged(text, m);
                    Copyable(text, m.Text);
                    var bubble = Ui.Box(13, Ui.White(0.14), text);
                    bubble.Padding = new Thickness(12, 8, 12, 8); bubble.HorizontalAlignment = HorizontalAlignment.Right;
                    var stack = new StackPanel { Margin = new Thickness(80, 0, 0, 0) };
                    stack.Children.Add(bubble);
                    if (m.Kind == Kind.Read)
                    {
                        var read = Ui.Row(4, Ui.Icon("check", 8, Ui.Brush(Ui.Orange)), Ui.Text("Read by Claude", 10, Ui.Brush(Ui.Orange)));
                        read.HorizontalAlignment = HorizontalAlignment.Right; read.Margin = new Thickness(0, 4, 0, 0);
                        stack.Children.Add(read);
                    }
                    return stack;
                }
                case Kind.Ended:
                case Kind.Failed:
                {
                    var dot = Ui.Dot(8, m.Kind == Kind.Ended ? Ui.DoneGreen : Ui.Red);
                    dot.Margin = new Thickness(0, 4, 0, 0);
                    return Marked(dot, Prose(m.Text, Ui.White(0.82)));
                }
                case Kind.Done:
                {
                    var row = Ui.Row(8, Ui.Term("✻", 12, Ui.White(0.5), false), Ui.Term(m.Text, 12, Ui.White(0.5), false));
                    row.Margin = new Thickness(0, 4, 0, 0);
                    return row;
                }
                case Kind.Tool:
                {
                    var dot = Ui.Dot(6, Ui.Orange);
                    dot.Margin = new Thickness(0, 4, 0, 0);
                    return Marked(dot, Mono(m.Text, 0.75));
                }
                case Kind.Result:
                {
                    var holder = new Border { Padding = new Thickness(14, 0, 0, 0), Child = Mono(m.Text, 0.45) };
                    return holder;
                }
                default:
                {
                    var stack = new StackPanel();
                    foreach (var piece in Pieces(m.Text))
                    {
                        FrameworkElement view;
                        if (piece.table != null) view = Table(piece.table);
                        else if (piece.code)
                        {
                            var b = Ui.Box(8, Ui.White(0.08), Mono(piece.text, 0.82));
                            b.Padding = new Thickness(8);
                            view = b;
                        }
                        else view = Prose(piece.text, Ui.White(0.82));
                        if (stack.Children.Count > 0) view.Margin = new Thickness(0, 8, 0, 0);
                        stack.Children.Add(view);
                    }
                    var dot = Ui.Dot(8, Colors.White);
                    dot.Margin = new Thickness(0, 4, 0, 0);
                    return Marked(dot, stack);
                }
            }
        }

        // Your message with each [Image #n] tag turned into a link to its picture.
        void Tagged(TextBlock block, Message m)
        {
            var used = 0;
            foreach (var part in Regex.Split(m.Text, @"(\[Image #\d+\])"))
            {
                if (used < m.Images.Count && Regex.IsMatch(part, @"^\[Image #\d+\]$"))
                {
                    var path = m.Images[used++];
                    var link = new Run(part) { Foreground = Ui.Brush(Ui.Orange), TextDecorations = TextDecorations.Underline, Cursor = Cursors.Hand };
                    link.MouseLeftButtonDown += (s, e) => { e.Handled = true; Viewer.Open(path); };
                    block.Inlines.Add(link);
                }
                else if (part.Length > 0) block.Inlines.Add(new Run(part));
            }
        }

        // Claude's text split into paragraphs, tables and fenced code.
        static List<(string text, bool code, List<string[]> table)> Pieces(string text)
        {
            var out_ = new List<(string, bool, List<string[]>)>();
            var plain = new List<string>();
            var table = new List<string[]>();
            List<string> code = null;
            void FlushPlain()
            {
                var joined = string.Join("\n", plain).Trim('\n');
                if (joined.Length > 0) out_.Add((joined, false, null));
                plain.Clear();
            }
            void FlushTable() { if (table.Count > 0) { out_.Add((null, false, table)); table = new List<string[]>(); } }
            foreach (var raw in text.Split('\n'))
            {
                var line = raw.TrimEnd('\r');
                var t = line.Trim();
                if (t.StartsWith("```"))
                {
                    if (code != null) { out_.Add((string.Join("\n", code), true, null)); code = null; }
                    else { FlushPlain(); FlushTable(); code = new List<string>(); }
                }
                else if (code != null) code.Add(line);
                else if (t.StartsWith("|") && t.EndsWith("|") && t.Length > 1)
                {
                    FlushPlain();
                    var cells = t.Substring(1, t.Length - 2).Replace("\\|", "\u0001").Split('|').Select(c => c.Replace('\u0001', '|').Trim()).ToArray();
                    if (!cells.All(c => c.Length > 0 && c.All(ch => "-: ".IndexOf(ch) >= 0))) table.Add(cells);
                }
                else
                {
                    FlushTable();
                    plain.Add(t.StartsWith("#") ? "**" + t.TrimStart('#', ' ') + "**" : line);
                }
            }
            if (code != null) out_.Add((string.Join("\n", code), true, null));
            FlushPlain(); FlushTable();
            return out_;
        }

        static FrameworkElement Table(List<string[]> rows)
        {
            var columns = rows.Max(r => r.Length);
            var grid = new Grid();
            for (var c = 0; c < columns; c++)
            {
                var longest = rows.Max(r => c < r.Length ? r[c].Length : 0);
                grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(Math.Clamp(longest, 4, 40), GridUnitType.Star) });
            }
            for (var i = 0; i < rows.Count; i++)
            {
                grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
                for (var c = 0; c < rows[i].Length; c++)
                {
                    var cell = Prose(rows[i][c], Ui.White(i == 0 ? 1 : 0.82));
                    if (i == 0) cell.FontWeight = FontWeights.Bold;
                    cell.Margin = new Thickness(c == 0 ? 0 : 16, 3, 0, 3);
                    Grid.SetRow(cell, i * 1); Grid.SetColumn(cell, c);
                    grid.Children.Add(cell);
                }
                if (i < rows.Count - 1)
                {
                    var rule = new Border { Height = 1, Background = Ui.White(0.18), VerticalAlignment = VerticalAlignment.Bottom };
                    Grid.SetRow(rule, i); Grid.SetColumnSpan(rule, columns);
                    grid.Children.Add(rule);
                }
            }
            var box_ = Ui.Box(8, Ui.White(0.06), grid);
            box_.Padding = new Thickness(12);
            return box_;
        }

        // One line like the terminal's "Ran 4 shell commands"; click for the logs.
        FrameworkElement ToolRun(ToolGroup run, bool isLive)
        {
            var open = openRuns.Contains(run.Id);
            var head = Ui.Row(8, new Grid { Width = 8, Children = { Ui.Icon(open ? "down" : "right", 8, Ui.White(0.55)) } }, Ui.Term(Data.Summary(run), 12, Ui.White(0.55), false));
            head.Background = Brushes.Transparent;
            head.Tap(() => { if (!openRuns.Remove(run.Id)) openRuns.Add(run.Id); Render(); });
            var stack = new StackPanel();
            stack.Children.Add(head);
            if (open)
                foreach (var m in run.Messages) { var v = Said(m); v.Margin = new Thickness(0, 8, 0, 0); stack.Children.Add(v); }
            else if (isLive && run.Messages.LastOrDefault(m => m.Kind == Kind.Tool) is Message call)
            {
                // Blinking dot and the call under it, as in the terminal.
                var parts = call.Text.Split(new[] { "  " }, StringSplitOptions.None);
                var dot = Ui.Dot(8, Color.FromArgb(204, 255, 255, 255));
                var blink = new System.Windows.Media.Animation.DoubleAnimationUsingKeyFrames { Duration = TimeSpan.FromSeconds(1), RepeatBehavior = System.Windows.Media.Animation.RepeatBehavior.Forever };
                blink.KeyFrames.Add(new System.Windows.Media.Animation.DiscreteDoubleKeyFrame(1, TimeSpan.Zero));
                blink.KeyFrames.Add(new System.Windows.Media.Animation.DiscreteDoubleKeyFrame(0, TimeSpan.FromSeconds(0.5)));
                dot.BeginAnimation(OpacityProperty, blink);
                var name = Ui.Term(parts[0], 12, Brushes.White, false);
                name.FontWeight = FontWeights.Bold;
                stack.Children.Add(Ui.Row(8, dot, name).With(0, 8));
                var what = Ui.Term(string.Join("  ", parts.Skip(1)), 11, Ui.White(0.6));
                var under = Marked(Ui.Term("└", 11, Ui.White(0.6), false), what);
                under.Margin = new Thickness(16, 4, 0, 0);
                stack.Children.Add(under);
            }
            return stack;
        }

        // ---- typing: Return sends, Shift+Return is a new line, Ctrl+V takes a copied picture.

        void BoxKey(object sender, KeyEventArgs e)
        {
            var ctrl = (Keyboard.Modifiers & ModifierKeys.Control) != 0;
            if (e.Key == Key.Escape) { e.Handled = true; onCancel(); }
            else if (e.Key == Key.Enter)
            {
                e.Handled = true;
                if ((Keyboard.Modifiers & ModifierKeys.Shift) != 0)
                {
                    var at = box.SelectionStart;
                    box.SelectedText = "\n";
                    box.SelectionLength = 0; box.SelectionStart = at + 1;
                }
                else onSend();
            }
            else if (ctrl && e.Key == Key.C && box.SelectionLength == 0) { e.Handled = true; onSkip(); }
        }

        void OnPaste(object sender, DataObjectPastingEventArgs e) { if (PasteImage()) e.CancelCommand(); }

        // A copied picture file, or a screenshot (picture and no text). Anything with text is text.
        bool PasteImage()
        {
            try
            {
                BitmapSource source = null;
                if (Clipboard.ContainsFileDropList())
                {
                    var file = Clipboard.GetFileDropList().Cast<string>()
                        .FirstOrDefault(f => Regex.IsMatch(f, @"\.(png|jpe?g|gif|webp|tiff?|bmp)$", RegexOptions.IgnoreCase));
                    if (file != null) source = BitmapFrame.Create(new Uri(file), BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
                }
                else if (!Clipboard.ContainsText() && Clipboard.ContainsImage()) source = Clipboard.GetImage();
                if (source == null) return false;
                var folder = Paths.In("pastes");
                Directory.CreateDirectory(folder);
                var path = IOPath.Combine(folder, "paste-" + (long)(Data.Now * 1000) + ".png");
                var png = new PngBitmapEncoder();
                png.Frames.Add(BitmapFrame.Create(source));
                using (var f = File.Create(path)) png.Save(f);
                images.Add(path);
                var tag = "[Image #" + images.Count + "] ";
                var at = box.SelectionStart;
                box.SelectedText = tag;
                box.SelectionLength = 0; box.SelectionStart = at + tag.Length;
                DrawThumbs();
                Measure();
                return true;
            }
            catch (Exception) { return false; }
        }

        void DrawThumbs()
        {
            thumbs.Children.Clear();
            thumbs.Visibility = images.Count == 0 ? Visibility.Collapsed : Visibility.Visible;
            for (var i = 0; i < images.Count; i++)
            {
                var path = images[i]; var n = i;
                var picture = new Border { Width = 40, Height = 32, CornerRadius = new CornerRadius(5), Background = new ImageBrush(Viewer.Load(path)) { Stretch = Stretch.UniformToFill } };
                var label = Ui.Row(6, picture, Ui.Text("Image #" + (i + 1), 11, Brushes.White, FontWeights.Medium));
                label.Background = Brushes.Transparent;
                label.ToolTip = "Show full screen";
                label.Tap(() => Viewer.Open(path));
                var remove = new Grid { Width = 20, Height = 20, Background = Brushes.Transparent };
                remove.Children.Add(Ui.Icon("xmark", 8, Ui.White(0.6)));
                remove.Tap(() =>
                {
                    var text = box.Text.Replace("[Image #" + (n + 1) + "] ", "").Replace("[Image #" + (n + 1) + "]", "");
                    for (var k = n + 2; k <= images.Count; k++) text = text.Replace("[Image #" + k + "]", "[Image #" + (k - 1) + "]");
                    box.Text = text;
                    images.Remove(path);
                    DrawThumbs();
                    Measure();
                });
                var chip = Ui.Box(8, Ui.White(0.1), Ui.Row(6, label, remove));
                chip.Padding = new Thickness(4); chip.Margin = new Thickness(0, 0, 8, 0);
                thumbs.Children.Add(chip);
            }
        }
    }

    // A pasted picture over the whole screen, above the island; click anywhere to close.
    static class Viewer
    {
        static Window window;
        public static BitmapImage Load(string path)
        {
            try
            {
                var b = new BitmapImage();
                b.BeginInit(); b.CacheOption = BitmapCacheOption.OnLoad; b.UriSource = new Uri(path); b.EndInit();
                return b;
            }
            catch (Exception) { return null; }
        }
        public static void Open(string path)
        {
            var image = Load(path);
            if (image == null) return;
            window?.Close();
            var w = new Window
            {
                WindowStyle = WindowStyle.None, AllowsTransparency = true, ShowInTaskbar = false, Topmost = true, ShowActivated = false,
                Background = Ui.Brush(Color.FromArgb(235, 0, 0, 0)), Left = 0, Top = 0,
                Width = SystemParameters.PrimaryScreenWidth, Height = SystemParameters.PrimaryScreenHeight,
                Content = new Image { Source = image, Stretch = Stretch.Uniform, StretchDirection = StretchDirection.DownOnly }
            };
            w.MouseDown += (s, e) => { w.Close(); if (window == w) window = null; };
            window = w;
            w.Show();
        }
    }
}

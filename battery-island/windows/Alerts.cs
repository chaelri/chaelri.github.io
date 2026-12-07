// The standalone islands (battery, and replies outside coding mode), the power watcher and the entry point.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;
using Path = System.Windows.Shapes.Path;
using IOPath = System.IO.Path;

namespace Island
{
    // Islands on screen at once stack downwards. One file per island, so separate processes can line up.
    sealed class AlertWindow : Overlay
    {
        const double NotchW = 185, NotchH = 32;
        readonly string mode, title, text, folder, session;
        readonly int percent;
        readonly bool compact, isReply;
        readonly Border body = new Border { Background = Brushes.Black, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
        readonly Border shadow = Ui.Shadow();
        readonly Grid inner = new Grid { VerticalAlignment = VerticalAlignment.Top, HorizontalAlignment = HorizontalAlignment.Center, Opacity = 0 };
        readonly Spring width = new Spring(NotchW), height = new Spring(NotchH), drop = new Spring(0);
        bool open, closing;
        TimeSpan lastFrame;
        readonly string stackDir = Paths.In("islands"), stackName;

        public AlertWindow(string mode, string[] args)
        {
            this.mode = mode;
            isReply = mode == "reply";
            compact = mode == "plug" || mode == "unplug";
            title = args.Length > 1 ? args[1] : "CLAUDE REPLIED!";
            text = args.Length > 2 ? args[2] : "New response.";
            folder = args.Length > 3 ? args[3] : "";
            session = args.Length > 4 ? args[4] : "";
            percent = args.Length > 1 && int.TryParse(args[1], out var p) ? p : Power.Percent;
            stackName = (isReply ? "1" : "0") + "-" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + "-" + (session.Length > 0 ? session.Replace("-", "") : "x") + "-" + Environment.ProcessId;

            Width = 480; Height = 220;
            Left = (SystemParameters.PrimaryScreenWidth - Width) / 2; Top = 0;
            Build();
            var root = new Grid();
            root.Children.Add(shadow);
            body.Child = inner;
            root.Children.Add(body);
            Content = root;
            body.Tap(() =>
            {
                if (isReply)   // a click jumps back to that session in VS Code
                {
                    var pids = (Environment.GetEnvironmentVariable("ISLAND_PIDS") ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Select(int.Parse).ToList();
                    Data.Jump(folder, pids);
                }
                Dismiss();
            });

            Directory.CreateDirectory(stackDir);
            File.WriteAllText(IOPath.Combine(stackDir, stackName), compact ? "compact" : isReply ? "reply" : "card");
            Loaded += (s, e) => Start();
        }

        void Start()
        {
            Place();
            Ui.Every(0.25, Place);
            Win32.Play(isReply ? Sounds.Reply(title) : Sounds.For(mode));
            Shape();
            CompositionTarget.Rendering += Frame;
            Ui.After(0.15, () => { open = true; width.Target = compact ? NotchW + 240 : 400; Size_(); });
            Ui.After(0.30, () => inner.BeginAnimation(OpacityProperty, new DoubleAnimation(1, TimeSpan.FromSeconds(0.3))));
            var left = isReply ? 6.0 : compact ? 2.8 : 7.0;   // only counts down while the pointer is elsewhere
            DispatcherTimer timer = null;
            timer = Ui.Every(0.25, () =>
            {
                var m = Mouse();
                if (Math.Abs(m.X - SystemParameters.PrimaryScreenWidth / 2) <= 200 && m.Y >= Top && m.Y <= Top + height.Value) return;
                left -= 0.25;
                if (left <= 0) { timer.Stop(); Dismiss(); }
            });
        }

        bool Floating => drop.Target > 0;
        double Inset => Floating ? 0 : NotchH;
        void Size_() => height.Target = !open ? NotchH : compact ? Inset + (Floating ? 36 : 4) : Inset + (isReply ? 96 : 80);

        void Frame(object sender, EventArgs e)
        {
            var now = ((RenderingEventArgs)e).RenderingTime;
            var dt = (now - lastFrame).TotalSeconds;
            if (dt <= 0) return;
            lastFrame = now;
            if (width.Step(dt, 0.45, 0.68) | height.Step(dt, 0.45, 0.68) | drop.Step(dt, 0.35, 0.85)) Shape();
        }
        void Shape()
        {
            var w = Math.Max(1, width.Value); var h = Math.Max(1, height.Value);
            var radius = open ? (compact ? 16 : 32) : 10;
            Ui.Corners(body, w, h, Floating ? radius : 0, radius);
            shadow.Width = w; shadow.Height = h; shadow.CornerRadius = body.CornerRadius;
            shadow.Visibility = open ? Visibility.Visible : Visibility.Hidden;
            inner.Margin = new Thickness(0, compact ? 0 : Math.Max(0, Inset - 4), 0, 0);
            Top = drop.Value;
            Opacity = Floating && !open ? 0 : 1;
        }

        // How far below the top of the screen this island sits (0 = attached to the notch).
        void Place()
        {
            var entries = Directory.GetFiles(stackDir).Select(IOPath.GetFileName).OrderBy(n => n, StringComparer.Ordinal).Where(n =>
            {
                if (n.StartsWith("!")) return false;
                if (int.TryParse(n.Split('-').Last(), out var pid) && Win32.Alive(pid)) return true;
                try { File.Delete(IOPath.Combine(stackDir, n)); } catch (Exception) { }   // left by a killed island
                return false;
            }).ToList();
            var me = entries.IndexOf(stackName);
            if (isReply && me >= 0)
            {
                // keep 4 replies, and a session replaces its own island
                if (entries.Count - me > 4 || (session.Length > 0 && entries.Skip(me + 1).Any(n => n.Contains(session.Replace("-", ""))))) Dismiss();
            }
            double y = 0;
            // The coding island sits on the notch: everything else goes under it.
            if (File.Exists(Paths.In("coding")) && File.Exists(Paths.In("coding.pid")) && int.TryParse(File.ReadAllText(Paths.In("coding.pid")), out var c) && Win32.Alive(c)) y += NotchH + 8;
            for (var i = 0; i < entries.Count && entries[i] != stackName; i++)
            {
                string kind;
                try { kind = File.ReadAllText(IOPath.Combine(stackDir, entries[i])); } catch (Exception) { kind = "reply"; }
                var tall = kind == "compact" ? (i == 0 ? 4 : 36) : kind == "reply" ? 96 : 80;
                y += tall + 8 + (i == 0 ? NotchH : 0);
            }
            if (drop.Target != y) { drop.Target = y; Size_(); }
        }

        void Dismiss()
        {
            if (closing) return;
            closing = true;
            inner.BeginAnimation(OpacityProperty, new DoubleAnimation(0, TimeSpan.FromSeconds(0.18)));
            Ui.After(0.08, () => { open = false; width.Target = NotchW; Size_(); });
            Ui.After(0.6, () =>
            {
                try { File.Delete(IOPath.Combine(stackDir, stackName)); } catch (Exception) { }
                Application.Current.Shutdown();
            });
        }

        // ---- content

        static void Pop(UIElement element, double delay)
        {
            var scale = new ScaleTransform(0.2, 0.2);
            element.RenderTransform = scale;
            element.RenderTransformOrigin = new Point(0.5, 0.5);
            var a = new DoubleAnimation(1, TimeSpan.FromSeconds(0.45)) { BeginTime = TimeSpan.FromSeconds(delay), EasingFunction = new BackEase { Amplitude = 0.8 } };
            scale.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            scale.BeginAnimation(ScaleTransform.ScaleYProperty, a);
        }

        void Build()
        {
            if (compact) { BuildPower(); return; }
            inner.Width = 400;
            if (isReply) { BuildReply(); return; }
            var accent = mode == "low" ? Ui.Red : Ui.Green;
            inner.Height = 80;
            var ring = new Grid { Width = 48, Height = 48, VerticalAlignment = VerticalAlignment.Center };
            if (mode == "charged")   // ripples while it is still plugged in
            {
                var ripple = new Ellipse { Stroke = Ui.Brush(accent), StrokeThickness = 2, RenderTransformOrigin = new Point(0.5, 0.5) };
                var scale = new ScaleTransform(1, 1);
                ripple.RenderTransform = scale;
                var grow = new DoubleAnimation(1, 1.5, TimeSpan.FromSeconds(1.3)) { BeginTime = TimeSpan.FromSeconds(0.9), RepeatBehavior = new RepeatBehavior(4) };
                scale.BeginAnimation(ScaleTransform.ScaleXProperty, grow);
                scale.BeginAnimation(ScaleTransform.ScaleYProperty, grow);
                ripple.BeginAnimation(OpacityProperty, new DoubleAnimation(0.8, 0, grow.Duration) { BeginTime = grow.BeginTime, RepeatBehavior = grow.RepeatBehavior });
                ring.Children.Add(ripple);
            }
            ring.Children.Add(new Ellipse { Stroke = Ui.Brush(Color.FromArgb(56, accent.R, accent.G, accent.B)), StrokeThickness = 5, Margin = new Thickness(-2.5) });
            var fraction = Math.Min(0.9999, percent / 100.0);
            var end = new Point(24 + 24 * Math.Sin(fraction * 2 * Math.PI), 24 - 24 * Math.Cos(fraction * 2 * Math.PI));
            var arc = new PathFigure { StartPoint = new Point(24, 0) };
            arc.Segments.Add(new ArcSegment(end, new Size(24, 24), 0, fraction > 0.5, SweepDirection.Clockwise, true));
            ring.Children.Add(new Path { Data = new PathGeometry(new[] { arc }), Stroke = Ui.Brush(accent), StrokeThickness = 5, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round });
            var icon = Ui.Icon(mode == "charged" ? "check" : mode == "low" ? "bolt" : "plug", 18, Ui.Brush(accent));
            if (mode == "charged") Pop(icon, 0.45);
            ring.Children.Add(icon);
            var words = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(16, 0, 0, 0) };
            words.Children.Add(Ui.Text(mode == "charged" ? "Fully charged" : mode == "low" ? "Please charge now" : "Remove the charger", 16, Brushes.White));
            words.Children.Add(Ui.Text(mode == "charged" ? "Safe to unplug now" : mode == "low" ? "Battery is running low" : "Charged enough", 13, Ui.White(0.62), FontWeights.Medium).With(0, 4));
            var line = new DockPanel { Margin = new Thickness(24, 0, 24, 0) };
            var number = Ui.Text(percent + "%", 26, Ui.Brush(accent));
            DockPanel.SetDock(ring, Dock.Left); DockPanel.SetDock(number, Dock.Right);
            line.Children.Add(ring); line.Children.Add(number); line.Children.Add(words);
            inner.Children.Add(line);
        }

        void BuildReply()
        {
            inner.Height = 96;
            var logo = Ui.Logo(title.StartsWith("CODEX"), 52);
            var zoom = new ScaleTransform(1, 1);   // idle: a slow zoom in and back
            var holder = new Grid { Width = 60, Height = 60, Children = { logo } };
            Pop(holder, 0.45);
            logo.RenderTransformOrigin = new Point(0.5, 0.5);
            logo.RenderTransform = zoom;
            var a = new DoubleAnimation(1, 1.12, TimeSpan.FromSeconds(1.4)) { BeginTime = TimeSpan.FromSeconds(0.5), AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } };
            zoom.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            zoom.BeginAnimation(ScaleTransform.ScaleYProperty, a);
            var words = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(16, 0, 0, 0) };
            words.Children.Add(Ui.Text(Data.Heading(title), 16, Brushes.White));
            var said = Ui.Text(text, 13, Ui.White(0.62), FontWeights.Medium, null, true);
            said.MaxHeight = 54; said.TextTrimming = TextTrimming.CharacterEllipsis; said.Margin = new Thickness(0, 4, 0, 0);
            words.Children.Add(said);
            var line = new DockPanel { Margin = new Thickness(24, 0, 24, 0) };
            DockPanel.SetDock(holder, Dock.Left);
            line.Children.Add(holder); line.Children.Add(words);
            inner.Children.Add(line);
        }

        // Plug / unplug: a short island that only grows sideways from the notch.
        void BuildPower()
        {
            var plug = mode == "plug";
            var accent = plug ? Ui.Green : percent <= 20 ? Ui.Red : Colors.White;
            inner.Width = NotchW + 240; inner.Height = 36;
            inner.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(120) });
            inner.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(NotchW) });
            inner.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(120) });
            var icon = Ui.Icon(plug ? "bolt" : "plug", 14, Ui.Brush(accent));
            if (plug) Pop(icon, 0.45);
            var left = Ui.Row(8, icon, Ui.Text(plug ? "Charging" : "Unplugged", 13, Brushes.White));
            left.HorizontalAlignment = HorizontalAlignment.Center; left.VerticalAlignment = VerticalAlignment.Center;
            var cell = new Grid { Width = 26, Height = 13, VerticalAlignment = VerticalAlignment.Center };
            cell.Children.Add(new Border { CornerRadius = new CornerRadius(4), BorderBrush = Ui.White(0.4), BorderThickness = new Thickness(1) });
            var fill = Ui.Box(2, Ui.Brush(accent));
            fill.HorizontalAlignment = HorizontalAlignment.Left; fill.Margin = new Thickness(2);
            fill.BeginAnimation(WidthProperty, new DoubleAnimation(plug ? 0 : 22, Math.Max(2, 22 * percent / 100.0), TimeSpan.FromSeconds(0.9)) { BeginTime = TimeSpan.FromSeconds(0.3) });
            cell.Children.Add(fill);
            var nub = Ui.Box(1, Ui.White(0.4)); nub.Width = 2; nub.Height = 5; nub.VerticalAlignment = VerticalAlignment.Center;
            var right = Ui.Row(8, Ui.Text(percent + "%", 13, Ui.Brush(accent)), Ui.Row(1, cell, nub));
            right.HorizontalAlignment = HorizontalAlignment.Center; right.VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn(right, 2);
            inner.Children.Add(left); inner.Children.Add(right);
        }
    }

    static class Program
    {
        static Process child;

        static void Spawn(string mode)
        {
            try { child?.Kill(); } catch (Exception) { }
            child = Process.Start(new ProcessStartInfo(Environment.ProcessPath, mode) { UseShellExecute = false });
        }

        // Plug, unplug, 80%, 20% and full, as the Mac's power notifications report them.
        static void Watch()
        {
            bool lastAC = Power.OnAC, toldFull = Power.OnAC && Power.Percent >= 100;
            var lastPct = Power.Percent;
            while (true)
            {
                Thread.Sleep(1000);
                bool now = Power.OnAC; var pct = Power.Percent;
                if (now != lastAC) { lastAC = now; toldFull = now && pct >= 100; Spawn(now ? "plug" : "unplug"); }
                else if (now && !toldFull && pct >= 100) { toldFull = true; Spawn("charged"); }
                else if (now && lastPct < 80 && pct >= 80) Spawn("full");
                else if (!now && lastPct > 20 && pct <= 20) Spawn("low");
                lastPct = pct;
            }
        }

        // Island coding | reply "TITLE" "message" [folder] [session] | watch | low|full|charged|plug|unplug [percent]
        [STAThread]
        static void Main(string[] args)
        {
            var mode = args.Length > 0 ? args[0] : "coding";
            Directory.CreateDirectory(Paths.Bling);
            Mutex one = null;
            if (mode == "watch" || mode == "coding")
            {
                // Every VS Code window may try to start it: one copy only.
                one = new Mutex(true, "Local\\CharlieIsland-" + mode, out var fresh);
                if (!fresh) return;
            }
            if (mode == "watch") { if (Power.Has) Watch(); return; }
            if (mode == "coding" && !File.Exists(Paths.In("coding"))) return;
            var app = new Application();
            app.DispatcherUnhandledException += (s, e) =>
            {
                try { File.AppendAllText(Paths.In("island.log"), DateTime.Now.ToString("s") + " " + e.Exception + "\n"); } catch (Exception) { }
                e.Handled = true;
            };
            app.Run(mode == "coding" ? new CodingWindow() : (Window)new AlertWindow(mode, args));
            GC.KeepAlive(one);
        }
    }
}

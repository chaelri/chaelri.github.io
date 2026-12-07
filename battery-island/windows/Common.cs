// Shared pieces of the Windows island: colours, fonts, icons, spring motion, Win32.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Shapes;
using System.Windows.Threading;
using Path = System.Windows.Shapes.Path;
using IOPath = System.IO.Path;

namespace Island
{
    static class Paths
    {
        public static readonly string Home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        public static readonly string Bling = IOPath.Combine(Home, "bling");
        public static readonly string App = AppContext.BaseDirectory;
        public static string In(params string[] parts) => IOPath.Combine(new[] { Bling }.Concat(parts).ToArray());
    }

    static class Ui
    {
        public static readonly Color Orange = Color.FromRgb(217, 120, 87);
        public static readonly Color Lavender = Color.FromRgb(176, 186, 245);
        public static readonly Color Green = Color.FromRgb(77, 222, 120);
        public static readonly Color Red = Color.FromRgb(255, 107, 92);
        public static readonly Color Amber = Color.FromRgb(255, 194, 71);
        public static readonly Color DoneGreen = Color.FromRgb(107, 186, 115);

        public static SolidColorBrush Brush(Color c) { var b = new SolidColorBrush(c); b.Freeze(); return b; }
        public static SolidColorBrush White(double o) => Brush(Color.FromArgb((byte)Math.Round(o * 255), 255, 255, 255));

        // SF Rounded stands in as M PLUS Rounded 1c (downloaded by install.ps1); Menlo as DejaVu Sans Mono.
        static FontFamily rounded;
        public static FontFamily Rounded
        {
            get
            {
                if (rounded != null) return rounded;
                var folder = IOPath.Combine(Paths.App, "fonts") + "\\";
                rounded = Directory.Exists(folder)
                    ? new FontFamily(new Uri(folder), "./#Rounded Mplus 1c, ./#M PLUS Rounded 1c, Segoe UI")
                    : new FontFamily("Segoe UI Variable Text, Segoe UI");
                return rounded;
            }
        }
        public static readonly FontFamily Mono = new FontFamily("DejaVu Sans Mono, Cascadia Mono, Consolas");

        public static TextBlock Text(string text, double size, Brush color, FontWeight? weight = null, FontFamily font = null, bool wrap = false)
        {
            var t = new TextBlock
            {
                Text = text, FontSize = size, Foreground = color, FontFamily = font ?? Rounded,
                FontWeight = weight ?? FontWeights.Bold, VerticalAlignment = VerticalAlignment.Center,
                TextWrapping = wrap ? TextWrapping.Wrap : TextWrapping.NoWrap,
                TextTrimming = wrap ? TextTrimming.None : TextTrimming.CharacterEllipsis
            };
            Typography.SetNumeralAlignment(t, FontNumeralAlignment.Tabular);
            return t;
        }
        public static TextBlock Term(string text, double size, Brush color, bool wrap = true) =>
            Text(text, size, color, FontWeights.Normal, Mono, wrap);

        // Inline markdown (bold, code) with the line breaks as written.
        public static void Styled(TextBlock block, string text, Brush plain)
        {
            block.Inlines.Clear();
            block.Foreground = plain;
            foreach (var part in Regex.Split(text, @"(\*\*[^*]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))"))
            {
                if (part.Length == 0) continue;
                if (part.Length > 4 && part.StartsWith("**") && part.EndsWith("**"))
                    block.Inlines.Add(new Run(part.Substring(2, part.Length - 4)) { FontWeight = FontWeights.Bold, Foreground = White(1) });
                else if (part.Length > 2 && part.StartsWith("`") && part.EndsWith("`"))
                    block.Inlines.Add(new Run(part.Substring(1, part.Length - 2)) { Foreground = Brush(Orange) });
                else if (part.StartsWith("[") && part.Contains("](") && part.EndsWith(")"))
                    block.Inlines.Add(new Run(part.Substring(1, part.IndexOf("](") - 1)) { TextDecorations = TextDecorations.Underline });
                else block.Inlines.Add(new Run(part));
            }
        }

        public static Border Box(double radius, Brush fill, UIElement child = null) =>
            new Border { CornerRadius = new CornerRadius(radius), Background = fill, Child = child };

        // Acts on press: rows are rebuilt as sessions change, so waiting for release loses clicks.
        public static T Tap<T>(this T element, Action action) where T : FrameworkElement
        {
            element.MouseLeftButtonDown += (s, e) => { e.Handled = true; action(); };
            return element;
        }
        public static T With<T>(this T element, double left = 0, double top = 0, double right = 0, double bottom = 0) where T : FrameworkElement
        {
            element.Margin = new Thickness(left, top, right, bottom);
            return element;
        }
        public static StackPanel Row(double gap, params UIElement[] items)
        {
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            foreach (var item in items.Where(i => i != null))
            {
                if (row.Children.Count > 0) { var f = (FrameworkElement)item; f.Margin = new Thickness(gap, f.Margin.Top, f.Margin.Right, f.Margin.Bottom); }
                row.Children.Add(item);
            }
            return row;
        }
        public static Ellipse Dot(double size, Color color) =>
            new Ellipse { Width = size, Height = size, Fill = Brush(color), VerticalAlignment = VerticalAlignment.Center };

        // The few SF Symbols the Mac island uses, drawn on a 10x10 grid.
        public static Path Icon(string name, double size, Brush color)
        {
            var data = name switch
            {
                "xmark" => "M1,1 L9,9 M9,1 L1,9",
                "check" => "M1,5.5 L3.8,8.5 L9,1.5",
                "plus" => "M5,0.5 L5,9.5 M0.5,5 L9.5,5",
                "right" => "M3,1 L7,5 L3,9",
                "down" => "M1,3 L5,7 L9,3",
                "bolt" => "M6,0 L1,5.8 L4.4,5.8 L3.6,10 L9,3.9 L5.4,3.9 Z",
                _ => "M3,0 L3,3 M7,0 L7,3 M1.5,3 L8.5,3 L8.5,5 C8.5,9 1.5,9 1.5,5 Z M5,8 L5,10",   // plug
            };
            var path = new Path
            {
                Data = Geometry.Parse(data), Width = size, Height = size, Stretch = Stretch.Uniform,
                VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center
            };
            if (name == "bolt" || name == "plug") path.Fill = color;
            if (name != "bolt")
            {
                path.Stroke = color; path.StrokeThickness = Math.Max(1.4, size / 7);
                path.StrokeStartLineCap = path.StrokeEndLineCap = PenLineCap.Round; path.StrokeLineJoin = PenLineJoin.Round;
            }
            return path;
        }

        public static Grid Circled(string icon, Action action, double size = 24, double iconSize = 9, Brush color = null, double fill = 0.14)
        {
            var g = new Grid { Width = size, Height = size, Background = Brushes.Transparent, VerticalAlignment = VerticalAlignment.Center };
            g.Children.Add(new Ellipse { Fill = White(fill) });
            g.Children.Add(Icon(icon, iconSize, color ?? White(0.7)));
            return g.Tap(action);
        }

        // The same logo files as the VS Code usage panel: the Claude asterisk is drawn here, OpenAI's is read.
        static DrawingImage claude, codex;
        public static Image Logo(bool isCodex, double size)
        {
            if (!isCodex && claude == null)
            {
                var group = new DrawingGroup();
                var spoke = Geometry.Parse("M0,0 Q0.82,-3.4 0.40,-8.7 Q0,-9.5 -0.40,-8.7 Q-0.82,-3.4 0,0 Z");
                double[] angle = { 0, 31, 64, 95, 128, 160, 193, 224, 257, 289, 322 };
                double[] length = { 1, .87, .97, .82, 1, .90, .96, .84, 1, .88, .94 };
                group.Children.Add(new GeometryDrawing(Brushes.Transparent, null, new RectangleGeometry(new Rect(-12, -12, 24, 24))));
                for (var i = 0; i < angle.Length; i++)
                {
                    var g = spoke.Clone();
                    var t = new TransformGroup();
                    t.Children.Add(new ScaleTransform(1, length[i]));
                    t.Children.Add(new RotateTransform(angle[i]));
                    g.Transform = t;
                    group.Children.Add(new GeometryDrawing(Brush(Orange), null, g));
                }
                group.Children.Add(new GeometryDrawing(Brush(Orange), null, new EllipseGeometry(new Point(0, 0), 1.15, 1.15)));
                claude = new DrawingImage(group);
            }
            if (isCodex && codex == null)
            {
                var group = new DrawingGroup();
                try
                {
                    var svg = File.ReadAllText(IOPath.Combine(Paths.App, "openai.svg"));
                    group.Children.Add(new GeometryDrawing(Brushes.White, null, Geometry.Parse(Regex.Match(svg, " d=\"([^\"]+)\"").Groups[1].Value)));
                }
                catch (Exception) { }
                codex = new DrawingImage(group);
            }
            return new Image { Source = isCodex ? codex : claude, Width = size, Height = size, VerticalAlignment = VerticalAlignment.Center };
        }

        // The black island itself: square at the top, round at the bottom, soft shadow underneath.
        public static void Corners(Border body, double w, double h, double top, double bottom)
        {
            body.Width = w; body.Height = h;
            body.CornerRadius = new CornerRadius(top, top, bottom, bottom);
            var g = new StreamGeometry();
            using (var c = g.Open())
            {
                var t = Math.Min(top, h / 2); var b = Math.Min(bottom, h / 2);
                c.BeginFigure(new Point(t, 0), true, true);
                c.LineTo(new Point(w - t, 0), true, false);
                c.ArcTo(new Point(w, t), new Size(t, t), 0, false, SweepDirection.Clockwise, true, false);
                c.LineTo(new Point(w, h - b), true, false);
                c.ArcTo(new Point(w - b, h), new Size(b, b), 0, false, SweepDirection.Clockwise, true, false);
                c.LineTo(new Point(b, h), true, false);
                c.ArcTo(new Point(0, h - b), new Size(b, b), 0, false, SweepDirection.Clockwise, true, false);
                c.LineTo(new Point(0, t), true, false);
                c.ArcTo(new Point(t, 0), new Size(t, t), 0, false, SweepDirection.Clockwise, true, false);
            }
            body.Clip = g;
        }
        public static Border Shadow() => new Border
        {
            Background = Brushes.Black, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top,
            Effect = new DropShadowEffect { BlurRadius = 32, ShadowDepth = 8, Direction = 270, Color = Colors.Black, Opacity = 0.45 },
            CacheMode = new BitmapCache()
        };

        public static void After(double seconds, Action work)
        {
            var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(seconds) };
            t.Tick += (s, e) => { t.Stop(); work(); };
            t.Start();
        }
        public static DispatcherTimer Every(double seconds, Action work)
        {
            var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(seconds) };
            t.Tick += (s, e) => work();
            t.Start();
            return t;
        }
    }

    // The terminal's "Clauding..." star, growing and shrinking.
    sealed class Spinner : TextBlock
    {
        static readonly string[] Frames = { "·", "✢", "✳︎", "✶", "✻", "✽", "✻", "✶", "✳︎", "✢" };
        public Spinner(double size, Color color)
        {
            Width = size + 2; Height = size * 1.7; FontSize = size * 1.3; FontWeight = FontWeights.Bold;
            Foreground = Ui.Brush(color); FontFamily = new FontFamily("Segoe UI Symbol");
            TextAlignment = TextAlignment.Center; VerticalAlignment = VerticalAlignment.Center;
            var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(120) };
            timer.Tick += (s, e) => Text = Frames[(int)(DateTime.Now.TimeOfDay.TotalSeconds / 0.12) % Frames.Length];
            Loaded += (s, e) => timer.Start();
            Unloaded += (s, e) => timer.Stop();
            Text = Frames[4];
        }
    }

    // SwiftUI's .spring(response:dampingFraction:).
    sealed class Spring
    {
        public double Value, Target, Velocity;
        public Spring(double start) { Value = Target = start; }
        public bool Step(double dt, double response, double damping)
        {
            if (Value == Target && Velocity == 0) return false;
            var w = 2 * Math.PI / response;
            for (var left = Math.Min(dt, 0.05); left > 0; left -= 0.004)
            {
                var step = Math.Min(left, 0.004);
                Velocity += (w * w * (Target - Value) - 2 * damping * w * Velocity) * step;
                Value += Velocity * step;
            }
            if (Math.Abs(Target - Value) < 0.3 && Math.Abs(Velocity) < 4) { Value = Target; Velocity = 0; }
            return true;
        }
    }

    // A borderless, always-on-top, see-through window that does not take the keyboard unless asked.
    class Overlay : Window
    {
        public IntPtr Handle;
        public bool Typing;
        IntPtr previous;

        public Overlay()
        {
            WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
            ShowInTaskbar = false; ResizeMode = ResizeMode.NoResize; Topmost = true; ShowActivated = false;
            UseLayoutRounding = true;
            SourceInitialized += (s, e) =>
            {
                Handle = new WindowInteropHelper(this).Handle;
                Win32.SetStyle(Handle, Win32.WS_EX_TOOLWINDOW | Win32.WS_EX_NOACTIVATE, true);
                HwndSource.FromHwnd(Handle).AddHook(Hook);
            };
            Ui.Every(1, Raise);
        }
        public void Raise()
        {
            if (Handle != IntPtr.Zero && !Win32.GameOnScreen()) Win32.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
        }
        protected virtual IntPtr Hook(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (msg == 0x0021 && !Typing) { handled = true; return new IntPtr(3); }   // WM_MOUSEACTIVATE: MA_NOACTIVATE
            return IntPtr.Zero;
        }
        public void TakeKeyboard()
        {
            var front = Win32.GetForegroundWindow();
            if (front != Handle) previous = front;
            Typing = true;
            Win32.SetForegroundWindow(Handle);
            Activate();
        }
        public void GiveKeyboard()
        {
            Typing = false;
            if (Win32.GetForegroundWindow() == Handle && previous != IntPtr.Zero) Win32.SetForegroundWindow(previous);
        }
        public void ClickThrough(bool on) { if (Handle != IntPtr.Zero) Win32.SetStyle(Handle, Win32.WS_EX_TRANSPARENT, on); }
        // The pointer in this window's units, from the top left of the screen.
        public Point Mouse()
        {
            Win32.GetCursorPos(out var p);
            var dpi = VisualTreeHelper.GetDpi(this);
            return new Point(p.X / dpi.DpiScaleX, p.Y / dpi.DpiScaleY);
        }
    }

    static class Win32
    {
        public const int WS_EX_TOOLWINDOW = 0x80, WS_EX_NOACTIVATE = 0x08000000, WS_EX_TRANSPARENT = 0x20;
        [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
        [StructLayout(LayoutKind.Sequential)] public struct POWER { public byte AC, Flag, Percent, Saver; public int Life, Full; }
        [StructLayout(LayoutKind.Sequential)] struct LASTINPUT { public int Size; public uint Time; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct ENTRY
        {
            public uint Size, Usage, Pid; public IntPtr Heap; public uint Module, Threads, Parent; public int Priority; public uint Flags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Exe;
        }
        [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
        [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
        [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
        [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
        [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUT info);
        [DllImport("kernel32.dll")] public static extern bool GetSystemPowerStatus(out POWER p);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
        [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint code);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr h, ref ENTRY e);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr h, ref ENTRY e);
        [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int cls, IntPtr buffer, int length, out int needed);
        [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern bool PlaySoundW(string file, IntPtr module, uint flags);

        [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
        [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
        // A game in exclusive full screen and in front: stay out of its way. Windows keeps reporting the
        // state after alt-tab, so the front window must also cover the whole screen.
        public static bool GameOnScreen() => SHQueryUserNotificationState(out var s) == 0 && s == 3
            && GetWindowRect(GetForegroundWindow(), out var r)
            && r.Left <= 0 && r.Top <= 0 && r.Right >= GetSystemMetrics(0) && r.Bottom >= GetSystemMetrics(1);
        public static void SetStyle(IntPtr h, int bit, bool on)
        {
            var now = GetWindowLong(h, -20);
            var next = on ? now | bit : now & ~bit;
            if (next != now) SetWindowLong(h, -20, next);
        }
        public static double IdleSeconds()
        {
            var info = new LASTINPUT { Size = 8 };
            return GetLastInputInfo(ref info) ? unchecked((uint)Environment.TickCount - info.Time) / 1000.0 : 0;
        }
        public static bool Alive(int pid)
        {
            var h = OpenProcess(0x1000, false, pid);
            if (h == IntPtr.Zero) return false;
            var ok = GetExitCodeProcess(h, out var code) && code == 259;
            CloseHandle(h);
            return ok;
        }
        // A process and everything above it: one of these is the shell of its VS Code terminal.
        public static List<int> Ancestry(int pid)
        {
            var parent = new Dictionary<int, int>();
            var snap = CreateToolhelp32Snapshot(2, 0);
            var e = new ENTRY { Size = (uint)Marshal.SizeOf<ENTRY>() };
            for (var ok = Process32FirstW(snap, ref e); ok; ok = Process32NextW(snap, ref e)) parent[(int)e.Pid] = (int)e.Parent;
            CloseHandle(snap);
            var chain = new List<int>();
            while (pid > 4 && chain.Count < 12 && !chain.Contains(pid))
            {
                chain.Add(pid);
                if (!parent.TryGetValue(pid, out pid)) break;
            }
            return chain;
        }
        public static string CommandLine(int pid)
        {
            var h = OpenProcess(0x1000, false, pid);
            if (h == IntPtr.Zero) return "";
            var buffer = Marshal.AllocHGlobal(65536);
            try
            {
                if (NtQueryInformationProcess(h, 60, buffer, 65536, out _) != 0) return "";
                var length = (ushort)Marshal.ReadInt16(buffer);
                return Marshal.PtrToStringUni(Marshal.ReadIntPtr(buffer, IntPtr.Size), length / 2);
            }
            finally { Marshal.FreeHGlobal(buffer); CloseHandle(h); }
        }
        public static void Play(string file)
        {
            if (file != null && File.Exists(file)) PlaySoundW(file, IntPtr.Zero, 0x00020000 | 0x0001);   // SND_FILENAME | SND_ASYNC
        }
    }

    static class Power
    {
        public static bool Has => Win32.GetSystemPowerStatus(out var p) && (p.Flag & 128) == 0 && p.Percent <= 100;
        public static int Percent => Win32.GetSystemPowerStatus(out var p) && p.Percent <= 100 ? p.Percent : 0;
        public static bool OnAC => Win32.GetSystemPowerStatus(out var p) && p.AC == 1;
    }

    static class Sounds
    {
        static string Media(string name) => IOPath.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Media", name + ".wav");
        public static string Reply(string title) => title.StartsWith("CODEX") ? null
            : title.StartsWith("HEADS") ? Media("tada")
            : title.StartsWith("QUESTION") ? Media("Windows Notify Messaging") : Media("Windows Proximity Notification");
        public static string For(string mode) => mode switch
        {
            "plug" => Media("Windows Hardware Insert"),
            "unplug" => Media("Windows Hardware Remove"),
            "low" => Media("Windows Battery Low"),
            "full" => Media("Windows Notify Calendar"),
            "charged" => Media("chimes"),
            _ => null,
        };
    }
}

using System.Diagnostics;
using System.Text;

namespace ClickFlow;

/// "Ask Claude in Chrome": runs `claude -p --chrome` headless with the step's instruction.
/// Claude Code uses the signed-in Claude subscription, so there is no API key and no extra
/// billing; the run counts against the 5-hour and weekly limits. Claude's final reply is
/// returned so a later Discord step can send it as {text}.
public static class ClaudeChrome
{
    const string Brief =
        "You are running unattended from ClickFlow. Use the Claude in Chrome browser tools to do the task below. " +
        "Work in a new tab, do not ask questions, and finish with one or two plain sentences saying what you did " +
        "or why you could not. Task:\n\n";

    public static async Task<string> Run(Step step, string lastOutput, string macroName, CancellationToken ct)
    {
        var task = MessageVars.Fill(step.Text, lastOutput, macroName).Trim();
        if (task.Length == 0) throw new EngineException("There is no instruction for Claude");
        var exe = FindClaude() ?? throw new EngineException("Claude Code isn't installed (no `claude` on this PC)");

        var psi = new ProcessStartInfo
        {
            FileName = exe.EndsWith(".cmd", StringComparison.OrdinalIgnoreCase) ? "cmd.exe" : exe,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            WorkingDirectory = Store.Directory,
        };
        if (psi.FileName == "cmd.exe") { psi.ArgumentList.Add("/c"); psi.ArgumentList.Add(exe); }
        foreach (var a in new[] { "-p", "--chrome", "--allowedTools", "mcp__claude-in-chrome__*" }) psi.ArgumentList.Add(a);

        using var proc = Process.Start(psi) ?? throw new EngineException("Couldn't start Claude Code");
        // The instruction goes in on stdin, so quotes and newlines never touch a command line.
        await proc.StandardInput.WriteAsync(Brief + task);
        proc.StandardInput.Close();
        var stdout = proc.StandardOutput.ReadToEndAsync();
        var stderr = proc.StandardError.ReadToEndAsync();

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(Math.Max(10, step.Seconds)));
        using var link = CancellationTokenSource.CreateLinkedTokenSource(ct, timeout.Token);
        try { await proc.WaitForExitAsync(link.Token); }
        catch (OperationCanceledException)
        {
            try { proc.Kill(entireProcessTree: true); } catch (Exception) { }
            ct.ThrowIfCancellationRequested();   // Stop pressed: unwind as a normal stop
            throw new EngineException($"Claude didn't finish within {Fmt.Seconds(step.Seconds)}");
        }

        var output = (await stdout).Trim();
        if (proc.ExitCode != 0)
        {
            var err = (await stderr).Trim();
            if (err.Length == 0) err = output;
            throw new EngineException($"Claude failed: {(err.Length > 300 ? err[..300] : err)}");
        }
        return output;
    }

    /// claude.exe from the native install, else claude.cmd / claude.exe found on PATH.
    static string? FindClaude()
    {
        var native = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".local", "bin", "claude.exe");
        if (File.Exists(native)) return native;
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
            foreach (var name in new[] { "claude.exe", "claude.cmd" })
                try { var p = Path.Combine(dir.Trim(), name); if (File.Exists(p)) return p; } catch (Exception) { }
        return null;
    }
}

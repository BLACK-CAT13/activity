using System;
using System.Diagnostics;
using System.Windows.Forms;

internal static class Worker
{
    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        using (Form window = new Form())
        using (Timer timer = new Timer())
        {
            // Preserve the successful, ordinary visible WinForms probe.
            window.Text = "Activity Detection Test";
            window.Width = 480;
            window.Height = 270;
            window.StartPosition = FormStartPosition.CenterScreen;
            window.WindowState = FormWindowState.Minimized;
            window.ShowInTaskbar = true;
            int parentId;
            long parentTicks;
            if (int.TryParse(Environment.GetEnvironmentVariable("GAL_PARENT_PID"), out parentId) &&
                long.TryParse(Environment.GetEnvironmentVariable("GAL_PARENT_TICKS"), out parentTicks))
            {
                timer.Interval = 2000;
                timer.Tick += delegate {
                    try {
                        using (Process parent = Process.GetProcessById(parentId))
                            if (parent.HasExited || parent.StartTime.ToUniversalTime().Ticks != parentTicks) window.Close();
                    } catch { window.Close(); }
                };
                timer.Start();
            }
            Application.Run(window);
        }
    }
}

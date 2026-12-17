using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed partial class MainWindow {
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int value,int size);
    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr wParam,IntPtr lParam);
    private bool integratedChrome;
    protected override CreateParams CreateParams { get { var p=base.CreateParams; if(integratedChrome){p.Style=(p.Style&~0x00C00000)|0x00040000|0x00080000|0x00020000|0x00010000;} return p; } }
    protected override void WndProc(ref Message m){if(integratedChrome&&m.Msg==0x0083){m.Result=IntPtr.Zero;return;}base.WndProc(ref m);}
    private static int ColorRef(string value){
        if(value==null||!System.Text.RegularExpressions.Regex.IsMatch(value,@"\A#[0-9a-fA-F]{6}\z"))return -1;
        var c=ColorTranslator.FromHtml(value);return c.R|(c.G<<8)|(c.B<<16);
    }
    private void ApplyWindowTheme(bool dark,bool integrated,string caption,string foreground){
        int bg=ColorRef(caption),fg=ColorRef(foreground);
        if(bg<0||fg<0)return;
        if(integratedChrome!=integrated){
            var oldState=WindowState;
            if(oldState==FormWindowState.Maximized)WindowState=FormWindowState.Normal;
            MaximizedBounds=Screen.FromControl(this).WorkingArea;
            integratedChrome=integrated;
            FormBorderStyle=integrated?FormBorderStyle.None:FormBorderStyle.Sizable;
            if(IsHandleCreated)UpdateStyles();
            if(oldState==FormWindowState.Maximized)WindowState=oldState;
        }
        int mode=dark?1:0;
        try{if(DwmSetWindowAttribute(Handle,20,ref mode,4)!=0)DwmSetWindowAttribute(Handle,19,ref mode,4);DwmSetWindowAttribute(Handle,35,ref bg,4);DwmSetWindowAttribute(Handle,36,ref fg,4);}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
        SendWindowState();
    }
    // One window and one WebView throughout. Resizing the host never starts a second session.
    private bool miniPlayer, savedTopMost, savedMaximized;
    private Rectangle savedBounds;
    private Size savedMinimum, savedMaximum;
    private Point? miniPosition;
    private void SendWindowState(){
        PostWeb(new{type="windowState",maximized=WindowState==FormWindowState.Maximized,mini=miniPlayer,pinned=miniPlayer && TopMost});
    }
    private static Point VisibleOrigin(Rectangle area,Point desired,Size size){
        return new Point(Math.Clamp(desired.X,area.Left,Math.Max(area.Left,area.Right-size.Width)),
            Math.Clamp(desired.Y,area.Top,Math.Max(area.Top,area.Bottom-size.Height)));
    }
    private void MiniMode(bool enable){
        if(enable==miniPlayer){SendWindowState();return;}
        if(enable){
            savedMaximized=WindowState==FormWindowState.Maximized;
            savedBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
            savedTopMost=TopMost; savedMinimum=MinimumSize; savedMaximum=MaximumSize;
            var area=Screen.FromControl(this).WorkingArea;
            try{
                miniPlayer=true;
                WindowState=FormWindowState.Normal;
                MinimumSize=Size.Empty; MaximumSize=Size.Empty;
                var scale=DeviceDpi/96.0;
                ClientSize=new Size((int)Math.Round(428*scale),(int)Math.Round(164*scale));
                MinimumSize=MaximumSize=Size;
                var origin=new Point(area.Right-Width-22,area.Bottom-Height-22);
                if(miniPosition.HasValue&&area.Contains(miniPosition.Value))origin=miniPosition.Value;
                Location=VisibleOrigin(area,origin,Size);
                TopMost=true;
            }catch{MiniMode(false);throw;}
        }else{
            miniPosition=Location;
            miniPlayer=false;TopMost=savedTopMost;
            WindowState=FormWindowState.Normal;
            MinimumSize=Size.Empty;MaximumSize=savedMaximum;MinimumSize=savedMinimum;
            var work=Screen.FromRectangle(savedBounds).WorkingArea;
            Bounds=new Rectangle(VisibleOrigin(work,savedBounds.Location,savedBounds.Size),savedBounds.Size);
            if(savedMaximized){MaximizedBounds=work;WindowState=FormWindowState.Maximized;}
        }
        SendWindowState();
    }
    private void WindowCommand(string action){
        if(action=="mini"){MiniMode(true);return;}
        if(action=="expand"){MiniMode(false);return;}
        if(action=="pin"&&miniPlayer){TopMost=!TopMost;SendWindowState();return;}
        if(LocalStore.TestMode)return;
        if(miniPlayer && action!="minimize" && action!="drag")return;
        if(action=="minimize"){WindowState=FormWindowState.Minimized;return;}
        if(action=="close"){Close();return;}
        if(action=="maximize"){MaximizedBounds=Screen.FromControl(this).WorkingArea;WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;SendWindowState();return;}
        if(!integratedChrome)return;
        var cursor=Cursor.Position;var location=(IntPtr)((cursor.X&0xffff)|((cursor.Y&0xffff)<<16));
        if(action=="drag"){ReleaseCapture();SendMessage(Handle,0xA1,(IntPtr)2,location);return;}
        if(WindowState!=FormWindowState.Normal)return;
        int edge=action switch{"left"=>1,"right"=>2,"top"=>3,"topLeft"=>4,"topRight"=>5,"bottom"=>6,"bottomLeft"=>7,"bottomRight"=>8,_=>0};
        if(edge!=0){ReleaseCapture();SendMessage(Handle,0x112,(IntPtr)(0xF000+edge),location);}
    }
}

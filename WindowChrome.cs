using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed partial class MainWindow {
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int value,int size);
    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr wParam,IntPtr lParam);
    private bool integratedChrome;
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
            FormBorderStyle=integrated?FormBorderStyle.None:FormBorderStyle.Sizable;
            integratedChrome=integrated;
            if(oldState==FormWindowState.Maximized)WindowState=oldState;
        }
        int mode=dark?1:0;
        try{if(DwmSetWindowAttribute(Handle,20,ref mode,4)!=0)DwmSetWindowAttribute(Handle,19,ref mode,4);DwmSetWindowAttribute(Handle,35,ref bg,4);DwmSetWindowAttribute(Handle,36,ref fg,4);}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
        SendWindowState();
    }
    private void SendWindowState(){PostWeb(new{type="windowState",maximized=WindowState==FormWindowState.Maximized});}
    private void WindowCommand(string action){
        if(LocalStore.TestMode)return;
        if(action=="minimize"){WindowState=FormWindowState.Minimized;return;}
        if(action=="close"){Close();return;}
        if(action=="maximize"){MaximizedBounds=Screen.FromControl(this).WorkingArea;WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;SendWindowState();return;}
        if(!integratedChrome)return;
        if(action=="drag"){ReleaseCapture();SendMessage(Handle,0xA1,(IntPtr)2,IntPtr.Zero);return;}
        if(WindowState!=FormWindowState.Normal)return;
        int edge=action switch{"left"=>1,"right"=>2,"top"=>3,"topLeft"=>4,"topRight"=>5,"bottom"=>6,"bottomLeft"=>7,"bottomRight"=>8,_=>0};
        if(edge!=0){ReleaseCapture();SendMessage(Handle,0x112,(IntPtr)(0xF000+edge),IntPtr.Zero);}
    }
}

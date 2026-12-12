using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class ResourceSample {
    public double? cpu,ram,ramUsed,ramTotal,gpu,vram,vramUsed,vramTotal,gpuTemp,gpuPower,gpuFan,gpuClock,appMemory,appCpu;
    public string gpuName, gpuStatus, timestamp;
}
internal sealed class ResourceReader {
    [StructLayout(LayoutKind.Sequential)] private struct FT { public uint Low,High; public ulong Value {get{return ((ulong)High<<32)|Low;}} }
    [StructLayout(LayoutKind.Sequential)] private struct MEM { public uint Length,Load; public ulong Total,Available,PageTotal,PageAvailable,VirtualTotal,VirtualAvailable,Extended; }
    [StructLayout(LayoutKind.Sequential)] private struct GMem {public ulong Total,Free,Used;}
    [StructLayout(LayoutKind.Sequential)] private struct Util {public uint Gpu,Memory;}
    [DllImport("kernel32.dll")] private static extern bool GetSystemTimes(out FT idle,out FT kernel,out FT user);
    [DllImport("kernel32.dll")] private static extern bool GlobalMemoryStatusEx(ref MEM m);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlInit_v2();
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlShutdown();
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetHandleByIndex_v2(uint i,out IntPtr h);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetName(IntPtr h,System.Text.StringBuilder s,uint len);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetUtilizationRates(IntPtr h,out Util u);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetMemoryInfo(IntPtr h,out GMem m);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetTemperature(IntPtr h,uint sensor,out uint v);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetPowerUsage(IntPtr h,out uint v);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetFanSpeed(IntPtr h,out uint v);
    [DllImport("nvml.dll",CallingConvention=CallingConvention.Cdecl)] private static extern int nvmlDeviceGetClockInfo(IntPtr h,uint type,out uint v);
    private ulong prevIdle,prevTotal;
    private bool haveCpu;
    private readonly System.Collections.Generic.Dictionary<int,double> prevProcess=new System.Collections.Generic.Dictionary<int,double>();
    private DateTime previousTime;
    private const double GiB=1073741824.0;
    private const double MiB=1048576.0;
    public ResourceSample Read(int[] ids) {
        var s=new ResourceSample{timestamp=DateTime.UtcNow.ToString("o"),gpuStatus="NVIDIA NVML unavailable"};
        FT i,k,u;
        if(GetSystemTimes(out i,out k,out u)){ulong total=k.Value+u.Value,idle=i.Value;if(haveCpu&&total>prevTotal&&idle>=prevIdle)s.cpu=Math.Max(0,Math.Min(100,100.0*(1-(double)(idle-prevIdle)/(total-prevTotal))));prevIdle=idle;prevTotal=total;haveCpu=true;}
        var mem=new MEM{Length=(uint)Marshal.SizeOf(typeof(MEM))};
        if(GlobalMemoryStatusEx(ref mem)&&mem.Total>0&&mem.Available<=mem.Total){s.ramUsed=(mem.Total-mem.Available)/GiB;s.ramTotal=mem.Total/GiB;s.ram=s.ramUsed/s.ramTotal*100;}
        double sum=0,delta=0;bool any=false,matched=false;var now=DateTime.UtcNow;
        var next=new System.Collections.Generic.Dictionary<int,double>();
        foreach(int id in ids.Distinct())try{using(var p=Process.GetProcessById(id)){sum+=p.PrivateMemorySize64/MiB;double c=p.TotalProcessorTime.TotalSeconds,old;next[id]=c;any=true;if(prevProcess.TryGetValue(id,out old)&&c>=old){delta+=c-old;matched=true;}}}catch{}
        if(any)s.appMemory=sum;
        if(matched&&previousTime!=DateTime.MinValue&&(now-previousTime).TotalSeconds>0)s.appCpu=Math.Min(100,100*delta/((now-previousTime).TotalSeconds*Environment.ProcessorCount));
        prevProcess.Clear();foreach(var p in next)prevProcess[p.Key]=p.Value;previousTime=now;
        bool init=false;
        try{
            if(nvmlInit_v2()!=0)return s;init=true;IntPtr h;
            if(nvmlDeviceGetHandleByIndex_v2(0,out h)!=0){s.gpuStatus="No NVIDIA GPU found";return s;}
            s.gpuStatus="NVIDIA device 0";var name=new System.Text.StringBuilder(128);
            if(nvmlDeviceGetName(h,name,128)==0)s.gpuName=name.ToString();
            Util a;GMem b;uint v;
            if(nvmlDeviceGetUtilizationRates(h,out a)==0)s.gpu=a.Gpu;
            if(nvmlDeviceGetMemoryInfo(h,out b)==0&&b.Total>0){s.vramUsed=b.Used/GiB;s.vramTotal=b.Total/GiB;s.vram=100.0*b.Used/b.Total;}
            if(nvmlDeviceGetTemperature(h,0,out v)==0)s.gpuTemp=v;
            if(nvmlDeviceGetPowerUsage(h,out v)==0)s.gpuPower=v/1000.0;
            if(nvmlDeviceGetFanSpeed(h,out v)==0)s.gpuFan=v;
            if(nvmlDeviceGetClockInfo(h,0,out v)==0)s.gpuClock=v;
        }catch(DllNotFoundException){}catch(EntryPointNotFoundException){s.gpuStatus="NVML API unavailable";}catch(Exception ex){s.gpuStatus="NVML: "+ex.Message;}finally{if(init)try{nvmlShutdown();}catch{}}
        return s;
    }
}
internal sealed partial class MainWindow {
    private readonly ResourceReader resourceReader=new ResourceReader();
    private bool resourceBusy;
    private async void RequestResourceSample(){
        if(resourceBusy||closing||LocalStore.TestMode)return;
        resourceBusy=true;
        try{
            var ids=new System.Collections.Generic.List<int>{Process.GetCurrentProcess().Id};
            if(session!=null&&session.Running)ids.Add(session.Process.Id);
            try{if(web!=null&&web.CoreWebView2!=null)foreach(var p in web.CoreWebView2.Environment.GetProcessInfos())ids.Add(p.ProcessId);}catch{}
            var sample=await Task.Run(()=>resourceReader.Read(ids.ToArray()));
            if(!closing)PostWeb(new{type="resources",sample});
        }catch(Exception ex){LocalStore.Log("resource-sample",ex.Message);}finally{resourceBusy=false;}
    }
}

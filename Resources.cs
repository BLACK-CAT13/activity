using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Linq;
using System.IO;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class ResourceSample {
    public double? cpu,ram,ramUsed,ramTotal,gpu,vram,vramUsed,vramTotal,gpuTemp,gpuPower,gpuFan,gpuClock,appMemory,appCpu;
    public string gpuName, gpuStatus, timestamp, sensorStatus;
    public double? cpuTemp,gpuFanRpm,cpuClock,cpuPower; public string cpuName; public int logicalProcessors=Environment.ProcessorCount; public CoreReading[] cores;
    public double? hostMemory,workerMemory,webMemory,hostCpu,workerCpu,webCpu;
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
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] private static extern IntPtr LoadLibraryEx(string path,IntPtr unused,uint flags);
    private IntPtr nvmlModule;
    private bool nvmlAttempted;
    private bool LoadNvml(){
        if(nvmlAttempted)return nvmlModule!=IntPtr.Zero;
        nvmlAttempted=true;
        var locations=new[]{Path.Combine(Environment.SystemDirectory,"nvml.dll"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"NVIDIA Corporation\NVSMI\nvml.dll")};
        foreach(var p in locations)if(File.Exists(p)){nvmlModule=LoadLibraryEx(p,IntPtr.Zero,0x00000100|0x00001000);if(nvmlModule!=IntPtr.Zero)return true;}
        return false;
    }
    private ulong prevIdle,prevTotal;
    private bool haveCpu;
    private readonly System.Collections.Generic.Dictionary<int,double> prevProcess=new System.Collections.Generic.Dictionary<int,double>();
    private DateTime previousTime;
    private const double GiB=1073741824.0;
    private const double MiB=1048576.0;
    private readonly HardwareSensors extended=new HardwareSensors();
    public void Close(){extended.Dispose();}
    private static string ReadCpuName(){
        try{return Convert.ToString(Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0","ProcessorNameString",""))?.Trim();}
        catch{return null;}
    }
    private readonly string cpuModel=ReadCpuName();
    public ResourceSample Read(int host,int worker,int[] webIds,bool useExtended=false) {
        var s=new ResourceSample{timestamp=DateTime.UtcNow.ToString("o"),gpuStatus="NVIDIA NVML unavailable",cpuName=cpuModel};
        FT i,k,u;
        if(GetSystemTimes(out i,out k,out u)){ulong total=k.Value+u.Value,idle=i.Value;if(haveCpu&&total>prevTotal&&idle>=prevIdle)s.cpu=Math.Max(0,Math.Min(100,100.0*(1-(double)(idle-prevIdle)/(total-prevTotal))));prevIdle=idle;prevTotal=total;haveCpu=true;}
        var mem=new MEM{Length=(uint)Marshal.SizeOf(typeof(MEM))};
        if(GlobalMemoryStatusEx(ref mem)&&mem.Total>0&&mem.Available<=mem.Total){s.ramUsed=(mem.Total-mem.Available)/GiB;s.ramTotal=mem.Total/GiB;s.ram=s.ramUsed/s.ramTotal*100;}
        double sum=0,delta=0;bool any=false,matched=false;var now=DateTime.UtcNow;
        var next=new System.Collections.Generic.Dictionary<int,double>();
        foreach(int id in new[]{host,worker}.Concat(webIds).Where(x=>x>0).Distinct())try{using(var p=Process.GetProcessById(id)){double memMiB=p.PrivateMemorySize64/MiB;sum+=memMiB;double c=p.TotalProcessorTime.TotalSeconds,old;next[id]=c;any=true;double? usage=null;if(prevProcess.TryGetValue(id,out old)&&c>=old&&previousTime!=DateTime.MinValue&&(now-previousTime).TotalSeconds>0){delta+=c-old;matched=true;usage=Math.Min(100,100*(c-old)/((now-previousTime).TotalSeconds*Environment.ProcessorCount));}if(id==host){s.hostMemory=memMiB;s.hostCpu=usage;}else if(id==worker){s.workerMemory=memMiB;s.workerCpu=usage;}else{s.webMemory=(s.webMemory??0)+memMiB;if(usage.HasValue)s.webCpu=Math.Min(100,(s.webCpu??0)+usage.Value);}}}catch{}
        if(any)s.appMemory=sum;
        if(matched&&previousTime!=DateTime.MinValue&&(now-previousTime).TotalSeconds>0)s.appCpu=Math.Min(100,100*delta/((now-previousTime).TotalSeconds*Environment.ProcessorCount));
        prevProcess.Clear();foreach(var p in next)prevProcess[p.Key]=p.Value;previousTime=now;
        bool init=false;
        try{
            if(!LoadNvml()||nvmlInit_v2()!=0)return s;init=true;IntPtr h;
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
        }catch(DllNotFoundException){}catch(EntryPointNotFoundException){s.gpuStatus="NVML API unavailable";}catch(Exception ex){s.gpuStatus="NVML: "+ex.Message;}finally{if(init)try{nvmlShutdown();}catch{}extended.Apply(s,useExtended);}
        return s;
    }
}
internal sealed partial class MainWindow {
    private readonly ResourceReader resourceReader=new ResourceReader();
    private bool resourceBusy;
    private DateTime resourceLast=DateTime.MinValue;
    private async void RequestResourceSample(){
        if(resourceBusy||closing||LocalStore.TestMode||(DateTime.UtcNow-resourceLast).TotalSeconds<state.ResourceSeconds-0.1)return;
        resourceBusy=true;resourceLast=DateTime.UtcNow;
        try{
            int host;using(var self=Process.GetCurrentProcess())host=self.Id;
            int worker=session!=null&&session.Running?session.Process.Id:0;
            var ids=new List<int>();
            try{if(web!=null&&web.CoreWebView2!=null)foreach(var p in web.CoreWebView2.Environment.GetProcessInfos())ids.Add(p.ProcessId);}catch{}
            bool useExtended=state.ExtendedSensors;
            var sample=await Task.Run(()=>resourceReader.Read(host,worker,ids.ToArray(),useExtended));
            if(!closing)PostWeb(new{type="resources",sample});
        }catch(Exception ex){LocalStore.Log("resource-sample",ex.Message);}finally{resourceBusy=false;if(closing)resourceReader.Close();}
    }
}

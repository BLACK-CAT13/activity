using System;
using System.Collections.Generic;
using System.Linq;
using LibreHardwareMonitor.Hardware;

internal sealed class HardwareSensors:IDisposable {
    private Computer computer;
    private bool attempted;
    private string failure;
    private static bool Valid(ISensor s)=>s.Value.HasValue&&float.IsFinite(s.Value.Value);
    private static double? Get(IEnumerable<ISensor> sensors,SensorType type,params string[] names){
        foreach(string name in names){var x=sensors.FirstOrDefault(s=>s.SensorType==type&&Valid(s)&&string.Equals(s.Name,name,StringComparison.OrdinalIgnoreCase));if(x!=null)return x.Value.Value;}
        return null;
    }
    private static IEnumerable<ISensor> Visit(IHardware h){
        h.Update();
        foreach(var s in h.Sensors)yield return s;
        foreach(var sub in h.SubHardware)foreach(var s in Visit(sub))yield return s;
    }
    public void Apply(ResourceSample sample,bool enabled){
        sample.sensorStatus=enabled?"Extended sensors initializing":"Extended sensors disabled";
        if(!enabled){Dispose();return;}
        if(!attempted){
            attempted=true;
            try{computer=new Computer{IsCpuEnabled=true,IsGpuEnabled=true};computer.Open();}
            catch(Exception ex){failure=ex.Message;try{computer?.Close();}catch{}computer=null;}
        }
        if(computer==null){sample.sensorStatus="Extended sensors unavailable: "+failure;return;}
        try{
            var cores=new List<CoreReading>();
            foreach(var h in computer.Hardware.Where(h=>h.HardwareType==HardwareType.Cpu)){
                var values=Visit(h).ToArray();
                sample.cpuName=String.IsNullOrEmpty(sample.cpuName)?h.Name:sample.cpuName+" / "+h.Name;
                var clocks=values.Where(x=>x.SensorType==SensorType.Clock&&Valid(x)&&x.Name.IndexOf("Core #",StringComparison.OrdinalIgnoreCase)>=0).Select(x=>(double)x.Value.Value).ToArray();
                if(clocks.Length>0)sample.cpuClock=sample.cpuClock.HasValue?Math.Max(sample.cpuClock.Value,clocks.Average()):clocks.Average();
                var watts=Get(values,SensorType.Power,"CPU Package","Package");if(watts.HasValue)sample.cpuPower=(sample.cpuPower??0)+watts.Value;
                var temp=Get(values,SensorType.Temperature,"CPU Package","Core (Tctl/Tdie)","Core (Tdie)","CPU Die (average)");
                if(temp.HasValue)sample.cpuTemp=sample.cpuTemp.HasValue?Math.Max(sample.cpuTemp.Value,temp.Value):temp;
                foreach(var s in values.Where(x=>x.SensorType==SensorType.Load&&Valid(x)&&x.Name.IndexOf("Core #",StringComparison.OrdinalIgnoreCase)>=0))
                    cores.Add(new CoreReading{name=h.Name+" / "+s.Name,load=Math.Clamp((double)s.Value.Value,0,100)});
            }
            sample.cores=cores.ToArray();
            var adapters=computer.Hardware.Where(h=>h.HardwareType==HardwareType.GpuAmd||h.HardwareType==HardwareType.GpuIntel||h.HardwareType==HardwareType.GpuNvidia).ToArray();
            // Never mix measurements from different adapters. Match NVML by unique name,
            // otherwise only use a non-NVML GPU when exactly one adapter is reported.
            IHardware gpu=null;
            if(!string.IsNullOrEmpty(sample.gpuName)){
                var matches=adapters.Where(h=>string.Equals(h.Name,sample.gpuName,StringComparison.OrdinalIgnoreCase)).ToArray();if(matches.Length==1)gpu=matches[0];
            }else if(adapters.Length==1){gpu=adapters[0];sample.gpuName=gpu.Name;sample.gpuStatus="LibreHardwareMonitor single adapter";}
            if(gpu!=null){
                var values=Visit(gpu).ToArray();
                sample.gpu??=Get(values,SensorType.Load,"GPU Core","GPU D3D 3D");
                sample.gpuTemp??=Get(values,SensorType.Temperature,"GPU Core");
                sample.gpuPower??=Get(values,SensorType.Power,"GPU Package","GPU Total Board Power","GPU Power");
                sample.gpuClock??=Get(values,SensorType.Clock,"GPU Core");
                sample.gpuFanRpm=Get(values,SensorType.Fan,"GPU Fan","GPU Fan 1");
                var used=Get(values,SensorType.SmallData,"GPU Memory Used");
                var total=Get(values,SensorType.SmallData,"GPU Memory Total");
                if(!sample.vramTotal.HasValue&&used.HasValue&&total.HasValue&&total>0&&used>=0&&used<=total){sample.vramUsed=used/1024;sample.vramTotal=total/1024;sample.vram=100*used/total;}
            }
            sample.sensorStatus="Extended sensors: "+cores.Count+" core readings; "+adapters.Length+" GPU adapter(s). Unavailable readings remain N/A.";
        }catch(Exception ex){sample.sensorStatus="Extended sensor read failed: "+ex.Message;}
    }
    public void Dispose(){try{computer?.Close();}catch{}computer=null;attempted=false;failure=null;}
}
internal sealed class CoreReading{public string name;public double load;}

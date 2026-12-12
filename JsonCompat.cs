// Preserve the legacy on-disk JSON shape, including public fields, object[] and /Date(ms)/ timestamps.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace System.Web.Script.Serialization {
    internal sealed class JavaScriptSerializer {
        public int MaxJsonLength {get;set;}=2097152;
        public int RecursionLimit {get;set;}=100;
        private JsonSerializerOptions Options(){
            var o=new JsonSerializerOptions{IncludeFields=true,PropertyNameCaseInsensitive=true,MaxDepth=RecursionLimit};
            o.Converters.Add(new LegacyDateConverter());
            o.Converters.Add(new UntypedConverter());
            return o;
        }
        private void Check(string json){if(json==null||json.Length>MaxJsonLength)throw new InvalidDataException("JSON length limit exceeded.");}
        public string Serialize(object value){var json=JsonSerializer.Serialize(value,Options());Check(json);return json;}
        public T Deserialize<T>(string json){Check(json);return JsonSerializer.Deserialize<T>(json,Options());}
        public object DeserializeObject(string json){return Deserialize<object>(json);}
    }
    internal sealed class LegacyDateConverter:JsonConverter<DateTime> {
        public override DateTime Read(ref Utf8JsonReader reader,Type t,JsonSerializerOptions options){
            if(reader.TokenType!=JsonTokenType.String)throw new JsonException("Expected a date string.");
            string s=reader.GetString();
            var m=Regex.Match(s??"",@"^/Date\((-?\d+)(?:[+-]\d{4})?\)/$");
            if(m.Success&&long.TryParse(m.Groups[1].Value,NumberStyles.Integer,CultureInfo.InvariantCulture,out long ms))
                return DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime;
            if(DateTime.TryParse(s,CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out DateTime dt))return dt;
            throw new JsonException("Unsupported date format.");
        }
        public override void Write(Utf8JsonWriter writer,DateTime value,JsonSerializerOptions options){
            writer.WriteRawValue("\"\\/Date("+new DateTimeOffset(value.ToUniversalTime()).ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture)+")\\/\"");
        }
    }
    internal sealed class UntypedConverter:JsonConverter<object> {
        public override object Read(ref Utf8JsonReader reader,Type t,JsonSerializerOptions options){
            using var doc=JsonDocument.ParseValue(ref reader);return ConvertElement(doc.RootElement);
        }
        private static object ConvertElement(JsonElement e){
            switch(e.ValueKind){
                case JsonValueKind.Object: return e.EnumerateObject().ToDictionary(p=>p.Name,p=>ConvertElement(p.Value));
                case JsonValueKind.Array: return e.EnumerateArray().Select(ConvertElement).ToArray();
                case JsonValueKind.String: return e.GetString();
                case JsonValueKind.True: return true;
                case JsonValueKind.False: return false;
                case JsonValueKind.Number: if(e.TryGetInt32(out int i))return i;if(e.TryGetInt64(out long l))return l;if(e.TryGetDecimal(out decimal d))return d;return e.GetDouble();
                case JsonValueKind.Null: return null;
                default: throw new JsonException("Unsupported JSON token.");
            }
        }
        public override void Write(Utf8JsonWriter writer,object value,JsonSerializerOptions options){
            if(value==null){writer.WriteNullValue();return;}
            if(value.GetType()==typeof(object)){writer.WriteStartObject();writer.WriteEndObject();return;}
            JsonSerializer.Serialize(writer,value,value.GetType(),options);
        }
    }
}

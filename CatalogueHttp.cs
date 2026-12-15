using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Threading;

// Only called from the catalogue, metadata and artwork background tasks.
// Neither a URL nor a file path is accepted from the WebView.
internal static class CatalogueHttp
{
    private static readonly HttpClient Client = new HttpClient(new SocketsHttpHandler {
        AllowAutoRedirect = false, UseCookies = false,
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate,
        PooledConnectionLifetime = TimeSpan.FromMinutes(5)
    });

    internal static byte[] Read(string url, int maxBytes, int seconds)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(seconds));
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.UserAgent.ParseAdd("Activity/7.0");
        using var response = Client.Send(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
        if (response.StatusCode != HttpStatusCode.OK)
            throw new HttpRequestException("HTTP " + (int)response.StatusCode);
        if (response.Content.Headers.ContentLength > maxBytes)
            throw new IOException("Response exceeds size limit.");
        using var input = response.Content.ReadAsStream(timeout.Token);
        using var buffer = new MemoryStream();
        byte[] block = new byte[32768];
        int count;
        while ((count = input.ReadAsync(block.AsMemory(), timeout.Token).AsTask().GetAwaiter().GetResult()) != 0) {
            if (buffer.Length + count > maxBytes) throw new IOException("Response exceeds size limit.");
            buffer.Write(block, 0, count);
        }
        return buffer.ToArray();
    }
}

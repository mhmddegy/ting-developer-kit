// Share this file between a Unity or Godot C# launcher. Use the native C ABI.
// Target desktop x64 with the Mono/.NET runtime and UTF-8 native interop.
using System;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Collections.Concurrent;

namespace Ting.Distribution
{
    public sealed class TingSession : IDisposable
    {
        const string Library = "ting_updater";
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
        delegate void Handler(IntPtr data, IntPtr state);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
        static extern int ting_start(out IntPtr session,
            [MarshalAs(UnmanagedType.LPUTF8Str)] string updater,
            [MarshalAs(UnmanagedType.LPUTF8Str)] string action,
            [MarshalAs(UnmanagedType.LPUTF8Str)] string config,
            [MarshalAs(UnmanagedType.LPUTF8Str)] string directory,
            [MarshalAs(UnmanagedType.LPUTF8Str)] string locale);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
        static extern int ting_control(IntPtr session, [MarshalAs(UnmanagedType.LPUTF8Str)] string control);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
        static extern int ting_wait(IntPtr session, Handler callback, IntPtr state);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
        static extern void ting_close(IntPtr session);

        // Mirrors ting_event in the v1 C header. Never retain borrowed pointers.
        [StructLayout(LayoutKind.Sequential)]
        struct NativeEvent
        {
            public IntPtr type, action, code, message, projectId, releaseId, path;
            public int available;
            public long done, total, speed, eta, downloaded, reused, pid;
            public IntPtr news, notice, json;
        }

        readonly ConcurrentQueue<string> events = new ConcurrentQueue<string>();
        readonly object gate = new object();
        IntPtr handle;
        public Task<int> Completion { get; }
        public bool TryRead(out string json) => events.TryDequeue(out json);
        public bool Pause() => Send("pause");
        public bool Resume() => Send("resume");
        public bool Cancel() => Send("cancel");
        bool Send(string action)
        {
            lock (gate) return handle != IntPtr.Zero && ting_control(handle, action) == 0;
        }
        public TingSession(string updater, string action, string config, string directory, string locale = "en")
        {
            foreach (string value in new[] { updater, action, config, directory, locale })
                if (string.IsNullOrEmpty(value) || value.IndexOf('\0') >= 0)
                    throw new ArgumentException("Missing or invalid updater argument.");
            if (IntPtr.Size != 8 || ting_start(out handle, updater, action, config, directory, locale) != 0)
                throw new InvalidOperationException("Could not start the Ting updater.");
            Completion = Task.Run(() => {
                try { return ting_wait(handle, Receive, IntPtr.Zero); }
                finally { lock (gate) { ting_close(handle); handle = IntPtr.Zero; } }
            });
        }
        void Receive(IntPtr data, IntPtr state)
        {
            var evt = Marshal.PtrToStructure<NativeEvent>(data);
            var line = Marshal.PtrToStringUTF8(evt.json);
            if (!string.IsNullOrEmpty(line)) events.Enqueue(line);
        }
        public void Dispose() { Cancel(); }
    }
}

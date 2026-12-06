import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { isAbsolute, join } from "node:path";
import { ApiError } from "../../errors.js";
import type { EngineLaunch } from "./host-config.js";

// The helper alone owns the non-inheritable Job handle. JOB_LIST assigns the
// engine before its first instruction; killing the helper closes the whole job
// even if the engine has already exited. No later operation looks up an old PID.
// https://learn.microsoft.com/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute
// https://learn.microsoft.com/windows/win32/api/jobapi2/nf-jobapi2-createjobobjectw
const jobScript = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$source = @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

public static class LexorderEngineJob {
    [StructLayout(LayoutKind.Sequential)]
    struct BasicLimits {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcesses;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct IoCounters {
        public ulong ReadOperations, WriteOperations, OtherOperations;
        public ulong ReadBytes, WriteBytes, OtherBytes;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimits {
        public BasicLimits Basic;
        public IoCounters Io;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct StartupInfo {
        public int Size;
        public string Reserved, Desktop, Title;
        public uint X, Y, XSize, YSize, XChars, YChars, Fill, Flags;
        public ushort ShowWindow, ReservedSize;
        public IntPtr ReservedBytes, Input, Output, Error;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct StartupInfoEx {
        public StartupInfo Startup;
        public IntPtr Attributes;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo {
        public IntPtr Process, Thread;
        public uint ProcessId, ThreadId;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    static extern IntPtr CreateJobObjectW(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int informationClass, ref ExtendedLimits value, uint size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool TerminateJobObject(IntPtr job, uint exitCode);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returnedSize);
    [DllImport("kernel32.dll")]
    static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    static extern bool CreateProcessW(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string directory, ref StartupInfoEx startup, out ProcessInfo process);
    [DllImport("kernel32.dll")]
    static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr GetStdHandle(int standardHandle);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr source, IntPtr targetProcess, out IntPtr target, uint access, bool inherit, uint options);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint WaitForSingleObject(IntPtr handle, uint timeout);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetExitCodeProcess(IntPtr process, out uint exitCode);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CloseHandle(IntPtr handle);

    static void Check(bool success, string operation) {
        if (!success) throw new Win32Exception(Marshal.GetLastWin32Error(), operation);
    }
    static string Quote(string value) {
        if (value == null || value.IndexOf('\0') >= 0) throw new ArgumentException("Invalid engine argument");
        var result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char character in value) {
            if (character == '\\') { slashes++; continue; }
            result.Append('\\', character == '\"' ? slashes * 2 + 1 : slashes);
            result.Append(character);
            slashes = 0;
        }
        result.Append('\\', slashes * 2).Append('\"');
        return result.ToString();
    }

    public static int Run(string executable, string[] arguments, string directory) {
        IntPtr job = IntPtr.Zero, attributes = IntPtr.Zero, jobs = IntPtr.Zero, handles = IntPtr.Zero;
        var pipes = new IntPtr[3];
        var process = new ProcessInfo();
        bool attributesReady = false;
        try {
            job = CreateJobObjectW(IntPtr.Zero, null);
            Check(job != IntPtr.Zero, "CreateJobObject");
            var limits = new ExtendedLimits();
            limits.Basic.Flags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, no breakaway.
            Check(SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(typeof(ExtendedLimits))), "SetInformationJobObject");

            IntPtr size = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size);
            Check(size != IntPtr.Zero, "Measure process attributes");
            attributes = Marshal.AllocHGlobal(size);
            Check(InitializeProcThreadAttributeList(attributes, 2, 0, ref size), "Initialize process attributes");
            attributesReady = true;
            jobs = Marshal.AllocHGlobal(IntPtr.Size);
            Marshal.WriteIntPtr(jobs, job);
            Check(UpdateProcThreadAttribute(attributes, 0, new IntPtr(0x2000D), jobs, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "Assign engine job at creation (Windows 10 or later)");

            IntPtr current = GetCurrentProcess();
            handles = Marshal.AllocHGlobal(3 * IntPtr.Size);
            for (int i = 0; i < pipes.Length; i++) {
                IntPtr source = GetStdHandle(-10 - i);
                Check(source != IntPtr.Zero && source != new IntPtr(-1), "Read inherited engine pipe");
                Check(DuplicateHandle(current, source, current, out pipes[i], 0, true, 2), "Duplicate engine pipe");
                Marshal.WriteIntPtr(handles, i * IntPtr.Size, pipes[i]);
            }
            // Only the three pipes are inherited; the job handle must stay here.
            Check(UpdateProcThreadAttribute(attributes, 0, new IntPtr(0x20002), handles, new IntPtr(3 * IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "Set inherited pipe handles");
            var startup = new StartupInfoEx();
            startup.Startup.Size = Marshal.SizeOf(typeof(StartupInfoEx));
            startup.Startup.Flags = 0x100; // STARTF_USESTDHANDLES
            startup.Startup.Input = pipes[0];
            startup.Startup.Output = pipes[1];
            startup.Startup.Error = pipes[2];
            startup.Attributes = attributes;
            var command = new StringBuilder(Quote(executable));
            foreach (string argument in arguments) command.Append(' ').Append(Quote(argument));
            Check(CreateProcessW(executable, command, IntPtr.Zero, IntPtr.Zero, true, 0x08080000, IntPtr.Zero, directory, ref startup, out process), "Create engine in job");
            Check(WaitForSingleObject(process.Process, UInt32.MaxValue) == 0, "Wait for engine");
            uint exitCode;
            Check(GetExitCodeProcess(process.Process, out exitCode), "Read engine exit code");
            return unchecked((int)exitCode);
        } finally {
            // Cleanup also runs when the engine exits before the host closes.
            // Forced helper termination closes this same sole handle in the OS.
            if (job != IntPtr.Zero) {
                TerminateJobObject(job, 1);
                CloseHandle(job);
            }
            if (process.Thread != IntPtr.Zero) CloseHandle(process.Thread);
            if (process.Process != IntPtr.Zero) CloseHandle(process.Process);
            foreach (IntPtr pipe in pipes) if (pipe != IntPtr.Zero) CloseHandle(pipe);
            if (attributesReady) DeleteProcThreadAttributeList(attributes);
            if (attributes != IntPtr.Zero) Marshal.FreeHGlobal(attributes);
            if (jobs != IntPtr.Zero) Marshal.FreeHGlobal(jobs);
            if (handles != IntPtr.Zero) Marshal.FreeHGlobal(handles);
        }
    }
}
'@
try {
    Add-Type -TypeDefinition $source -ErrorAction Stop
    $launch = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:LEXORDER_ENGINE_JOB_LAUNCH)) | ConvertFrom-Json
    [Environment]::SetEnvironmentVariable('LEXORDER_ENGINE_JOB_LAUNCH', $null, 'Process')
    $code = [LexorderEngineJob]::Run([string]$launch.executable, [string[]]$launch.arguments, [string]$launch.directory)
    exit $code
} catch {
    [Console]::Error.WriteLine('lexorder engine job: ' + $_.Exception.Message)
    exit 125
}
`;

/** Fixed helper code, with launch values transported as data rather than script. */
export function spawnWindowsEngineJob(launch: EngineLaunch): ChildProcessWithoutNullStreams {
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot || !isAbsolute(systemRoot)) {
    throw new ApiError(503, "lexorder_engine_launch_paths", "无法定位 Windows 引擎进程管理程序。");
  }
  const [executable, ...arguments_] = launch.command;
  const encodedLaunch = Buffer.from(JSON.stringify({ executable, arguments: arguments_, directory: launch.cwd }), "utf8").toString("base64");
  return spawn(join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", Buffer.from(jobScript, "utf16le").toString("base64")], {
      cwd: launch.cwd,
      env: { ...process.env, ...launch.environment, LEXORDER_ENGINE_JOB_LAUNCH: encodedLaunch },
      shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    });
}

import fs from 'fs';
import path from 'path';
import { exec, spawn } from 'child_process';
import si from 'systeminformation';

// Security Guardrail: Regex patterns for destructive commands on Windows
const DESTRUCTIVE_COMMAND_REGEX = /\b(del\b.*\/s|rd\b.*\/s|rmdir\b.*\/s|format\b|cipher\b|mkfs\b|sfc\b|dism\b|registry\b|reg\b\s+delete)\b/i;

/**
 * Validates command safety
 * @param {string} command 
 * @returns {boolean} True if safe, false if destructive
 */
export function isCommandSafe(command) {
  if (DESTRUCTIVE_COMMAND_REGEX.test(command)) {
    return false;
  }
  return true;
}

/**
 * Expose local tools for the AI Agent
 */
export const tools = {
  // 1. Get Hardware and System Telemetry
  getHardwareStats: async () => {
    try {
      const cpu = await si.currentLoad();
      const mem = await si.mem();
      const battery = await si.battery();
      const osInfo = await si.osInfo();
      const fsSize = await si.fsSize();
      
      // Calculate disk usage
      const mainDisk = fsSize[0] || { size: 0, used: 0 };
      const diskUsagePct = mainDisk.size ? (mainDisk.used / mainDisk.size) * 100 : 0;

      return {
        success: true,
        cpu: {
          load: Math.round(cpu.currentLoad),
          cores: cpu.cpus.map(c => Math.round(c.load))
        },
        ram: {
          total: Math.round(mem.total / (1024 * 1024 * 1024) * 10) / 10, // GB
          used: Math.round(mem.used / (1024 * 1024 * 1024) * 10) / 10,  // GB
          percentage: Math.round((mem.used / mem.total) * 100)
        },
        disk: {
          total: Math.round((mainDisk.size || 0) / (1024 * 1024 * 1024) * 10) / 10, // GB
          used: Math.round((mainDisk.used || 0) / (1024 * 1024 * 1024) * 10) / 10,   // GB
          percentage: Math.round(diskUsagePct)
        },
        battery: {
          percentage: battery.percent,
          isCharging: battery.isCharging,
          hasBattery: battery.hasBattery
        },
        os: {
          platform: osInfo.platform,
          distro: osInfo.distro,
          hostname: osInfo.hostname
        }
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 2. Read contents of a local directory
  readDirectory: async ({ dirPath = '.' }) => {
    try {
      const resolvedPath = path.resolve(dirPath);
      const items = await fs.promises.readdir(resolvedPath, { withFileTypes: true });
      
      const files = [];
      const directories = [];

      for (const item of items) {
        const itemPath = path.join(resolvedPath, item.name);
        try {
          const stats = await fs.promises.stat(itemPath);
          const detail = {
            name: item.name,
            path: itemPath,
            size: stats.size,
            updatedAt: stats.mtime
          };

          if (item.isDirectory()) {
            directories.push(detail);
          } else {
            files.push(detail);
          }
        } catch (statErr) {
          // Skip broken symlinks or locked files
        }
      }

      return {
        success: true,
        currentDir: resolvedPath,
        directories,
        files: files.slice(0, 150) // limit output list size
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 3. Read content of a specific file
  readFile: async ({ filePath }) => {
    try {
      const resolvedPath = path.resolve(filePath);
      
      // Limit read size to prevent flooding context window (max 200KB)
      const stats = await fs.promises.stat(resolvedPath);
      if (stats.size > 200 * 1024) {
        return { 
          success: false, 
          error: `File is too large (${Math.round(stats.size / 1024)}KB). Maximum readable size is 200KB.` 
        };
      }

      const content = await fs.promises.readFile(resolvedPath, 'utf8');
      return {
        success: true,
        filePath: resolvedPath,
        content
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 4. Create or write content to a file
  writeFile: async ({ filePath, content }) => {
    try {
      const resolvedPath = path.resolve(filePath);
      // Ensure folder structure exists
      await fs.promises.mkdir(path.dirname(resolvedPath), { recursive: true });
      await fs.promises.writeFile(resolvedPath, content, 'utf8');
      return {
        success: true,
        filePath: resolvedPath,
        message: 'File written successfully.'
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 5. Run a command inside Windows shell
  runTerminalCommand: async ({ command }) => {
    if (!isCommandSafe(command)) {
      return {
        success: false,
        requiresApproval: true,
        reason: 'Command flagged as high-risk/destructive. Manual user approval required.',
        command
      };
    }

    return new Promise((resolve) => {
      // Execute in cmd on Windows
      exec(command, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error) {
          resolve({
            success: false,
            code: error.code,
            stdout: stdout.trim(),
            stderr: stderr.trim() || error.message
          });
        } else {
          resolve({
            success: true,
            stdout: stdout.trim(),
            stderr: stderr.trim()
          });
        }
      });
    });
  },

  // 6. Launch an application (e.g. notepad.exe, calc.exe)
  openApplication: async ({ appName }) => {
    return new Promise((resolve) => {
      // Windows command: 'start appname' launches standard programs
      // Or we can execute it directly if a full path is provided
      const startCmd = `start "" "${appName}"`;
      
      exec(startCmd, (error) => {
        if (error) {
          // Try running directly without start
          exec(`"${appName}"`, (directErr) => {
            if (directErr) {
              resolve({
                success: false,
                error: `Could not launch application '${appName}'. ${directErr.message}`
              });
            } else {
              resolve({
                success: true,
                message: `Launched ${appName} directly.`
              });
            }
          });
        } else {
          resolve({
            success: true,
            message: `Launched ${appName} via Windows start.`
          });
        }
      });
    });
  },

  // 7. Get running process list
  getProcessList: async () => {
    try {
      const processes = await si.processes();
      // Sort processes by CPU/memory usage and keep top 25
      const sorted = (processes.list || [])
        .sort((a, b) => b.cpu - a.cpu || b.mem - a.mem)
        .slice(0, 25)
        .map(p => ({
          pid: p.pid,
          name: p.name,
          cpu: Math.round(p.cpu * 10) / 10,
          mem: Math.round(p.mem * 10) / 10,
          status: p.state
        }));

      return {
        success: true,
        total: processes.all,
        running: processes.running,
        blocked: processes.blocked,
        list: sorted
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 8. Terminate a process by PID
  killProcess: async ({ pid }) => {
    try {
      const processId = parseInt(pid, 10);
      if (isNaN(processId)) throw new Error('Invalid PID');
      
      // On Windows use taskkill /F /PID
      return new Promise((resolve) => {
        exec(`taskkill /F /PID ${processId}`, (error, stdout, stderr) => {
          if (error) {
            resolve({
              success: false,
              error: stderr.trim() || error.message
            });
          } else {
            resolve({
              success: true,
              message: `Process ${processId} terminated successfully.`
            });
          }
        });
      });
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // 9. Focus, Maximize, Minimize, Type Text, or Press keys in an application
  controlApplication: async ({ appName = '', windowTitle = '', keysText = '', action = 'focus' }) => {
    return new Promise((resolve) => {
      // Build a robust PowerShell script to control the window using Win32 API
      const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class Win32 {
    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@

$processes = Get-Process | Where-Object { 
  ($_.MainWindowTitle -and $_.MainWindowTitle -like "*${windowTitle}*") -or 
  ($_.Name -eq "${appName}") 
}

if ($processes) {
  $proc = $processes | Select-Object -First 1
  $hwnd = $proc.MainWindowHandle
  if ($hwnd -ne [IntPtr]::Zero) {
    # Actions: focus = 5, maximize = 3, minimize = 2, restore = 9
    $nCmdShow = 5
    if ("${action}" -eq "maximize") { $nCmdShow = 3 }
    elseif ("${action}" -eq "minimize") { $nCmdShow = 2 }
    elseif ("${action}" -eq "typeText" -or "${action}" -eq "pressKey") { $nCmdShow = 9 }

    [Win32]::ShowWindow($hwnd, $nCmdShow)
    [Win32]::SetForegroundWindow($hwnd)
    Start-Sleep -Milliseconds 400

    if ("${action}" -eq "typeText" -or "${action}" -eq "pressKey") {
      Add-Type -AssemblyName System.Windows.Forms
      # Send keys
      [System.Windows.Forms.SendKeys]::SendWait("${keysText}")
    }
    Write-Output "Successfully executed action '${action}' on window '${windowTitle}'."
  } else {
    Write-Error "Window handle is zero for process '${appName}'."
  }
} else {
  Write-Error "No process matches window title '${windowTitle}' or app name '${appName}'."
}
      `;

      // Write script to a temp file and execute it to bypass string quoting issues
      const tempScriptPath = path.join(process.cwd(), 'temp_control.ps1');
      fs.writeFileSync(tempScriptPath, psScript, 'utf8');

      exec(`powershell -ExecutionPolicy Bypass -File "${tempScriptPath}"`, (error, stdout, stderr) => {
        // Clean up temp script file
        try {
          fs.unlinkSync(tempScriptPath);
        } catch {}

        if (error) {
          resolve({
            success: false,
            error: stderr.trim() || error.message
          });
        } else {
          resolve({
            success: true,
            stdout: stdout.trim(),
            stderr: stderr.trim()
          });
        }
      });
    });
  }
};

import React from 'react';
import { Cpu, HardDrive, ShieldAlert, Activity, BatteryCharging, BatteryWarning } from 'lucide-react';

interface DiagnosticData {
  cpu: { load: number; cores: number[] };
  ram: { total: number; used: number; percentage: number };
  disk: { total: number; used: number; percentage: number };
  battery: { percentage: number; isCharging: boolean; hasBattery: boolean };
  os: { platform: string; distro: string; hostname: string };
}

interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  status: string;
}

interface DiagnosticsHUDProps {
  stats: DiagnosticData | null;
  processes: ProcessInfo[];
  onKillProcess: (pid: number) => void;
}

export default function DiagnosticsHUD({ stats, processes, onKillProcess }: DiagnosticsHUDProps) {
  if (!stats) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: 'var(--color-cyan)',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.8rem'
      }}>
        <Activity className="w-5 h-5 animate-pulse" style={{ marginRight: '8px' }} />
        CONNECTING TELEMETRY SCANNER...
      </div>
    );
  }

  return (
    <div className="diagnostics-grid">
      {/* 1. CPU Section */}
      <div className="stat-item">
        <div className="stat-label-row">
          <span><Cpu className="w-3.5 h-3.5 inline" style={{ verticalAlign: 'text-bottom', marginRight: '4px' }} /> CPU Core Load</span>
          <span className="stat-val">{stats.cpu.load}%</span>
        </div>
        <div className="stat-progress-bg">
          <div className="stat-progress-bar" style={{ width: `${stats.cpu.load}%` }} />
        </div>
        {/* Core breakdown */}
        <div style={{ display: 'flex', gap: '2px', marginTop: '4px' }}>
          {stats.cpu.cores.map((coreLoad, idx) => (
            <div 
              key={idx} 
              style={{
                flex: 1,
                height: '4px',
                backgroundColor: `rgba(0, 242, 254, ${Math.max(0.1, coreLoad / 100)})`,
                borderRadius: '1px'
              }}
              title={`Core ${idx + 1}: ${coreLoad}%`}
            />
          ))}
        </div>
      </div>

      {/* 2. RAM Section */}
      <div className="stat-item">
        <div className="stat-label-row">
          <span>Memory Usage</span>
          <span className="stat-val">{stats.ram.used} / {stats.ram.total} GB ({stats.ram.percentage}%)</span>
        </div>
        <div className="stat-progress-bg">
          <div 
            className="stat-progress-bar" 
            style={{ 
              width: `${stats.ram.percentage}%`,
              background: 'linear-gradient(90deg, var(--color-purple), var(--color-magenta))'
            }} 
          />
        </div>
      </div>

      {/* 3. Disk Section */}
      <div className="stat-item">
        <div className="stat-label-row">
          <span><HardDrive className="w-3.5 h-3.5 inline" style={{ verticalAlign: 'text-bottom', marginRight: '4px' }} /> Disk Storage</span>
          <span className="stat-val">{stats.disk.used} / {stats.disk.total} GB ({stats.disk.percentage}%)</span>
        </div>
        <div className="stat-progress-bg">
          <div 
            className="stat-progress-bar" 
            style={{ 
              width: `${stats.disk.percentage}%`,
              background: 'linear-gradient(90deg, var(--color-cyan), var(--color-green))'
            }} 
          />
        </div>
      </div>

      {/* 4. Battery Section */}
      {stats.battery.hasBattery && (
        <div className="stat-item">
          <div className="stat-label-row">
            <span>
              {stats.battery.isCharging ? (
                <BatteryCharging className="w-3.5 h-3.5 inline text-green-400" style={{ verticalAlign: 'text-bottom', marginRight: '4px' }} />
              ) : stats.battery.percentage < 20 ? (
                <BatteryWarning className="w-3.5 h-3.5 inline text-red-500 animate-pulse" style={{ verticalAlign: 'text-bottom', marginRight: '4px' }} />
              ) : (
                <BatteryCharging className="w-3.5 h-3.5 inline text-slate-400" style={{ verticalAlign: 'text-bottom', marginRight: '4px', transform: 'rotate(90deg)' }} />
              )}
              Battery Level
            </span>
            <span className="stat-val" style={{ color: stats.battery.percentage < 20 ? 'var(--color-red)' : 'var(--color-green)' }}>
              {stats.battery.percentage}% {stats.battery.isCharging ? '[CHARGING]' : ''}
            </span>
          </div>
          <div className="stat-progress-bg">
            <div 
              className="stat-progress-bar" 
              style={{ 
                width: `${stats.battery.percentage}%`,
                background: stats.battery.percentage < 20 
                  ? 'var(--color-red)' 
                  : stats.battery.isCharging 
                  ? 'var(--color-green)' 
                  : 'var(--color-yellow)'
              }} 
            />
          </div>
        </div>
      )}

      {/* 5. Process Matrix Monitor */}
      <div className="process-list-container">
        <h4 style={{ 
          fontFamily: 'var(--font-title)', 
          fontSize: '0.75rem', 
          color: '#fff', 
          letterSpacing: '1px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}>
          <Activity className="w-4 h-4 text-cyan-400" />
          ACTIVE CYBER MATRIX PROCESSES
        </h4>
        
        <div className="process-table-wrapper">
          <table className="process-table">
            <thead>
              <tr>
                <th>PID</th>
                <th>PROCESS NAME</th>
                <th>CPU</th>
                <th>MEM</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {processes.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: '12px' }}>
                    NO PROCESS DATA RECORDED
                  </td>
                </tr>
              ) : (
                processes.map((proc) => (
                  <tr key={proc.pid} className="process-row">
                    <td>{proc.pid}</td>
                    <td style={{ color: '#fff', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={proc.name}>
                      {proc.name}
                    </td>
                    <td style={{ color: proc.cpu > 20 ? 'var(--color-magenta)' : 'var(--color-cyan)' }}>
                      {proc.cpu}%
                    </td>
                    <td>{proc.mem}%</td>
                    <td>
                      <button 
                        onClick={() => onKillProcess(proc.pid)} 
                        className="kill-btn animate-pulse"
                        title="Force Taskkill"
                      >
                        KILL
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

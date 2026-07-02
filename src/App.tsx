import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Terminal as TermIcon, 
  Cpu, 
  HardDrive, 
  User, 
  Bot, 
  Volume2, 
  VolumeX, 
  Settings, 
  Activity, 
  AlertTriangle 
} from 'lucide-react';
import HolographicAgent from './components/HolographicAgent';
import DiagnosticsHUD from './components/DiagnosticsHUD';
import QuantumTerminal from './components/QuantumTerminal';
import FileMatrix from './components/FileMatrix';

const BACKEND_URL = 'http://localhost:8085';

export default function App() {
  // Connection and Settings State
  const [isOnline, setIsOnline] = useState(false);
  const [models, setModels] = useState<string[]>(['nvidia/nemotron-3-ultra-550b-a55b:free', 'qwen2.5-coder:latest']);
  const [activeModel, setActiveModel] = useState('nvidia/nemotron-3-ultra-550b-a55b:free');
  const [speakReplies, setSpeakReplies] = useState(true);

  // Agent State
  const [agentStatus, setAgentStatus] = useState<'idle' | 'thinking' | 'speaking' | 'listening'>('idle');
  const [terminalHistory, setTerminalHistory] = useState<any[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [isListening, setIsListening] = useState(false);

  // Diagnostics State
  const [sysStats, setSysStats] = useState<any>(null);
  const [processList, setProcessList] = useState<any[]>([]);

  // Explorer State
  const [explorerPath, setExplorerPath] = useState('.');
  const [explorerDirs, setExplorerDirs] = useState<any[]>([]);
  const [explorerFiles, setExplorerFiles] = useState<any[]>([]);

  const recognitionRef = useRef<any>(null);

  // 1. Check health & fetch models on mount
  useEffect(() => {
    const initApp = async () => {
      try {
        const healthRes = await fetch(`${BACKEND_URL}/api/health`);
        const healthData = await healthRes.json();
        if (healthData.status === 'online') {
          setIsOnline(true);
          fetchModels();
          loadDirectory('.');
          // JARVIS Vocal greeting
          setTimeout(() => {
            speakText("J.A.R.V.I.S. system initialized. Online and ready, sir.");
          }, 800);
        }
      } catch (err) {
        console.warn("[AetherOS Bridge] Backend offline. Verify node server/index.js is running.");
      }
    };
    initApp();

    // Setup Web Speech API for voice command input
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setAgentStatus('listening');
        setIsListening(true);
      };

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setTerminalInput(transcript);
        // Automatically send the voice prompt
        submitPrompt(transcript);
      };

      rec.onerror = () => {
        setAgentStatus('idle');
        setIsListening(false);
      };

      rec.onend = () => {
        setAgentStatus('idle');
        setIsListening(false);
      };

      recognitionRef.current = rec;
    }
  }, []);

  // 2. Telemetry Diagnostics SSE Stream
  useEffect(() => {
    if (!isOnline) return;

    console.log("[AetherOS App] Opening Live SSE Telemetry connection...");
    const eventSource = new EventSource(`${BACKEND_URL}/api/stream/diagnostics`);

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.stats) setSysStats(data.stats);
        if (data.processes) setProcessList(data.processes.list || []);
      } catch (err) {
        console.error("Failed to parse telemetry event data:", err);
      }
    };

    eventSource.onerror = () => {
      console.warn("SSE Telemetry stream disconnected. Retrying...");
      setIsOnline(false);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [isOnline]);

  const fetchModels = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/models`);
      const data = await res.json();
      if (data.success && data.models.length > 0) {
        setModels(prev => Array.from(new Set([...data.models, ...prev])));
      }
    } catch (err) {
      console.warn("Failed to retrieve Ollama models:", err);
    }
  };

  const loadDirectory = async (dirPath: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel,
          messages: [{ role: 'user', content: `List the files in the directory path: "${dirPath}". Output only the tool call, do not speak.` }]
        })
      });
      const data = await res.json();
      
      // Look for readDirectory tool results inside agent steps
      if (data.steps) {
        const fileStep = data.steps.find((s: any) => s.tool === 'readDirectory');
        if (fileStep && fileStep.toolResult && fileStep.toolResult.success) {
          const result = fileStep.toolResult;
          setExplorerPath(result.currentDir);
          setExplorerDirs(result.directories || []);
          setExplorerFiles(result.files || []);
        }
      }
    } catch (err) {
      console.warn("Failed to load directory:", err);
    }
  };

  // Speaks agent responses aloud
  const speakText = (text: string) => {
    if (!speakReplies || !window.speechSynthesis) return;
    
    // Clean text (remove XML/JSON tags and code blocks for speech)
    const cleanText = text
      .replace(/<[^>]*>/g, '')
      .replace(/```[\s\S]*?```/g, '[Displaying output details]')
      .trim();

    window.speechSynthesis.cancel(); // Stop current speech
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.onstart = () => setAgentStatus('speaking');
    utterance.onend = () => setAgentStatus('idle');
    window.speechSynthesis.speak(utterance);
  };

  const submitPrompt = async (promptContent: string) => {
    if (!promptContent.trim()) return;

    // Reset input
    setTerminalInput('');

    // Append prompt to logs
    const userMsg = { role: 'user', content: promptContent };
    setTerminalHistory(prev => [...prev, userMsg]);
    setAgentStatus('thinking');

    try {
      // Gather chat history (limit to last 8 messages to prevent context blowup)
      const chatHistory = [...terminalHistory, userMsg].slice(-8);

      const res = await fetch(`${BACKEND_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel,
          messages: chatHistory
        })
      });

      const data = await res.json();

      if (data.success) {
        if (data.status === 'requires_approval') {
          // Security prompt
          setTerminalHistory(prev => [...prev, {
            role: 'assistant',
            content: data.thought,
            status: 'requires_approval',
            commandId: data.commandId,
            command: data.command,
            thought: data.thought,
            steps: data.steps
          }]);
          setAgentStatus('idle');
        } else {
          // Completed normally
          setTerminalHistory(prev => [...prev, {
            role: 'assistant',
            content: data.response,
            steps: data.steps
          }]);
          setAgentStatus('idle');
          speakText(data.response);

          // If directory listing was triggered during task, refresh explorer
          const hasDirWrite = data.steps?.some((s: any) => s.tool === 'writeFile' || s.tool === 'runTerminalCommand');
          if (hasDirWrite) {
            loadDirectory(explorerPath);
          }
        }
      }
    } catch (err: any) {
      setTerminalHistory(prev => [...prev, {
        role: 'assistant',
        content: `Error communicating with bridge: ${err.message}`
      }]);
      setAgentStatus('idle');
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    submitPrompt(terminalInput);
  };

  const handleApproveCommand = async (commandId: string, approved: boolean) => {
    // Optimistic UI update
    setTerminalHistory(prev =>
      prev.map(msg => 
        msg.commandId === commandId 
          ? { ...msg, status: approved ? 'approved' : 'rejected' }
          : msg
      )
    );

    if (approved) {
      setAgentStatus('thinking');
    }

    try {
      const res = await fetch(`${BACKEND_URL}/api/approve-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commandId, approved })
      });
      const data = await res.json();
      
      if (data.success && approved) {
        setTerminalHistory(prev => [...prev, {
          role: 'assistant',
          content: data.response,
          steps: data.steps
        }]);
        setAgentStatus('idle');
        speakText(data.response);
        loadDirectory(explorerPath); // Refresh files
      }
    } catch (err: any) {
      setTerminalHistory(prev => [...prev, {
        role: 'assistant',
        content: `Approval execution error: ${err.message}`
      }]);
      setAgentStatus('idle');
    }
  };

  const handleMicToggle = () => {
    if (!recognitionRef.current) {
      alert("Web Speech recognition not supported or mic permissions blocked.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      recognitionRef.current.start();
    }
  };

  const handleKillProcess = async (pid: number) => {
    const confirm = window.confirm(`Terminate process PID ${pid}?`);
    if (!confirm) return;
    
    // Dispatch kill request as an agent directive to prove agent execution
    submitPrompt(`kill process with pid ${pid}`);
  };

  const handleFileAction = (actionType: 'read' | 'summarize', filePath: string) => {
    if (actionType === 'read') {
      submitPrompt(`Read the contents of the file: "${filePath}"`);
    } else {
      submitPrompt(`Analyze the file "${filePath}" and summarize its contents.`);
    }
  };

  return (
    <div className="os-desktop">
      {/* SCANLINE Retro Effect */}
      <div className="crt-overlay" />

      {/* HUD System Top Bar */}
      <header className="hud-header">
        <div className="hud-title-group">
          <h1 className="hud-logo">AetherOS</h1>
          <span className="hud-tagline">AGENTIC COGNITION GRID // V1.0.0</span>
        </div>

        <div className="hud-controls">
          {/* TTS Speech Switch */}
          <button 
            onClick={() => setSpeakReplies(!speakReplies)}
            style={{
              background: 'transparent',
              border: 'none',
              color: speakReplies ? 'var(--color-cyan)' : '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center'
            }}
            title={speakReplies ? "Mute TTS responses" : "Enable TTS responses"}
          >
            {speakReplies ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          {/* Model dropdown */}
          <select 
            value={activeModel} 
            onChange={(e) => setActiveModel(e.target.value)}
            className="model-selector"
          >
            {models.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
            {models.length === 0 && <option>qwen2.5-coder:latest</option>}
          </select>

          {/* Server Bridge Link Indicator */}
          <div className="ollama-status-badge">
            <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
            <span>BRIDGE {isOnline ? 'CONNECTED' : 'OFFLINE'}</span>
          </div>
        </div>
      </header>

      {/* Main 3-Column HUD Grid */}
      <main className="desktop-workspace">
        
        {/* Column 1: central visual core */}
        <section className="hud-panel">
          <div className="panel-header">
            <h2 className="panel-title"><Bot className="w-4 h-4" /> Cognitive Avatar</h2>
            <span style={{ fontSize: '0.65rem', color: 'var(--color-cyan)' }}>VIRTUAL CORE</span>
          </div>
          <div className="panel-body">
            <HolographicAgent status={agentStatus} activeModel={activeModel} />
          </div>
        </section>

        {/* Column 2: Terminal Console */}
        <section className="hud-panel" style={{ gridColumn: 'span 1' }}>
          <div className="panel-header">
            <h2 className="panel-title"><TermIcon className="w-4 h-4" /> Quantum Command Console</h2>
            <span style={{ fontSize: '0.65rem', color: 'var(--color-magenta)' }}>TTY1</span>
          </div>
          <div className="panel-body">
            <QuantumTerminal
              history={terminalHistory}
              inputValue={terminalInput}
              isListening={isListening}
              onInputChange={setTerminalInput}
              onSend={handleSend}
              onMicToggle={handleMicToggle}
              onApproveCommand={handleApproveCommand}
            />
          </div>
        </section>

        {/* Column 3: Split stats + file explorer */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 0 }}>
          
          {/* Telemetry diagnostics */}
          <div className="hud-panel" style={{ flex: '1.2', minHeight: 0 }}>
            <div className="panel-header">
              <h2 className="panel-title"><Cpu className="w-4 h-4" /> System Telemetry</h2>
              <span style={{ fontSize: '0.65rem', color: 'var(--color-green)' }}>DIAGNOSTICS</span>
            </div>
            <div className="panel-body">
              <DiagnosticsHUD 
                stats={sysStats} 
                processes={processList} 
                onKillProcess={handleKillProcess} 
              />
            </div>
          </div>

          {/* Directory File browser */}
          <div className="hud-panel" style={{ flex: '1', minHeight: 0 }}>
            <div className="panel-header">
              <h2 className="panel-title"><HardDrive className="w-4 h-4" /> File Matrix</h2>
              <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>FILE SYSTEM</span>
            </div>
            <div className="panel-body">
              <FileMatrix
                currentPath={explorerPath}
                directories={explorerDirs}
                files={explorerFiles}
                onNavigate={loadDirectory}
                onRefresh={() => loadDirectory(explorerPath)}
                onFileAction={handleFileAction}
              />
            </div>
          </div>

        </section>

      </main>
    </div>
  );
}

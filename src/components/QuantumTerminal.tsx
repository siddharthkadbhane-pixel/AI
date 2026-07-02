import React, { useRef, useEffect } from 'react';
import { Mic, Terminal, ShieldAlert, Sparkles } from 'lucide-react';

interface TerminalStep {
  step: number;
  thought?: string;
  tool?: string;
  args?: any;
  toolResult?: any;
}

interface TerminalMessage {
  role: 'user' | 'assistant';
  content: string;
  steps?: TerminalStep[];
  status?: 'complete' | 'requires_approval' | 'rejected';
  commandId?: string;
  command?: string;
  thought?: string;
}

interface QuantumTerminalProps {
  history: TerminalMessage[];
  inputValue: string;
  isListening: boolean;
  onInputChange: (val: string) => void;
  onSend: (e: React.FormEvent) => void;
  onMicToggle: () => void;
  onApproveCommand: (cmdId: string, approved: boolean) => void;
}

export default function QuantumTerminal({
  history,
  inputValue,
  isListening,
  onInputChange,
  onSend,
  onMicToggle,
  onApproveCommand
}: QuantumTerminalProps) {
  const historyEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll terminal to bottom when logs stream
  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  return (
    <div className="terminal-wrapper">
      <div className="terminal-history">
        {/* Welcome Banner */}
        <div className="terminal-line" style={{ color: '#64748b', fontSize: '0.75rem' }}>
          [AETHER OS v1.0.0 HOST CONTROL PROTOCOL ACTIVE]<br />
          [SYSTEM TYPE: LOCAL AGENT BRIDGE via SSE]<br />
          [SECURE SHELL COMPILED // VOX CONTROL INHERITED]<br />
          Type a request in plain English or standard terminal commands.
        </div>

        {history.map((msg, idx) => (
          <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {/* User message line */}
            {msg.role === 'user' && (
              <div className="terminal-line terminal-user">
                {msg.content}
              </div>
            )}

            {/* Agent text reply */}
            {msg.role === 'assistant' && msg.content && (
              <div className="terminal-line terminal-agent">
                {msg.content}
              </div>
            )}

            {/* Detailed Agent Reasoning Steps */}
            {msg.role === 'assistant' && msg.steps && msg.steps.map((step, sIdx) => (
              <div key={sIdx} style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                
                {/* Agent thoughts */}
                {step.thought && (
                  <div className="terminal-agent-thought">
                    [Thought Step {step.step}]: {step.thought}
                  </div>
                )}

                {/* Tool call trigger */}
                {step.tool && (
                  <div style={{ color: 'var(--color-yellow)', fontSize: '0.75rem' }}>
                    &gt;&gt; Executing System Tool: <span style={{ color: 'var(--color-magenta)' }}>{step.tool}</span>
                    {step.args && Object.keys(step.args).length > 0 && ` (${JSON.stringify(step.args)})`}
                  </div>
                )}

                {/* Tool call response */}
                {step.toolResult && (
                  <pre className="terminal-tool-result">
                    {JSON.stringify(step.toolResult, null, 2)}
                  </pre>
                )}
              </div>
            ))}

            {/* Guardrail prompt if agent requests execution of a flagged command */}
            {msg.status === 'requires_approval' && msg.commandId && (
              <div className="guardrail-card">
                <div className="guardrail-header">
                  <ShieldAlert className="w-4 h-4" />
                  HIGH-RISK COMMAND DETECTED
                </div>
                <div className="terminal-agent-thought">
                  {msg.thought || 'The agent requested a local shell script execution.'}
                </div>
                <div className="guardrail-cmd">
                  {msg.command}
                </div>
                <div className="guardrail-actions">
                  <button 
                    onClick={() => onApproveCommand(msg.commandId!, true)}
                    className="btn-approve"
                  >
                    Approve Execution
                  </button>
                  <button 
                    onClick={() => onApproveCommand(msg.commandId!, false)}
                    className="btn-deny"
                  >
                    Block Command
                  </button>
                </div>
              </div>
            )}

            {/* Rejected notification */}
            {msg.status === 'rejected' && (
              <div style={{ color: 'var(--color-red)', fontSize: '0.75rem', paddingLeft: '16px' }}>
                [System Guard]: Command execution blocked by developer policy. Task cancelled.
              </div>
            )}
          </div>
        ))}
        <div ref={historyEndRef} />
      </div>

      {/* Console Input Bar */}
      <form onSubmit={onSend} className="terminal-input-container">
        <span className="terminal-input-prefix">&gt;</span>
        <input
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={isListening ? "Listening to mic..." : "Ask AetherOS to do something..."}
          className="terminal-input"
          disabled={isListening}
        />
        
        {/* Toggle Speech microphone */}
        <button 
          type="button" 
          onClick={onMicToggle}
          className={`mic-button ${isListening ? 'active' : ''}`}
          title={isListening ? "Stop voice listening" : "Activate voice command"}
        >
          <Mic className="w-4 h-4" />
        </button>
        
        <button 
          type="submit" 
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--color-cyan)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            cursor: 'pointer',
            fontWeight: 'bold'
          }}
        >
          EXECUTE
        </button>
      </form>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Shield, Sparkles, Terminal } from 'lucide-react';

interface HolographicAgentProps {
  status: 'idle' | 'thinking' | 'speaking' | 'listening';
  activeModel: string;
}

export default function HolographicAgent({ status, activeModel }: HolographicAgentProps) {
  const [waveHeights, setWaveHeights] = useState<number[]>([4, 6, 8, 12, 8, 6, 4]);
  const [eyeBlink, setEyeBlink] = useState(false);

  // Animate speech wave heights based on agent activity
  useEffect(() => {
    if (status === 'idle') {
      setWaveHeights([4, 6, 8, 6, 4]);
      return;
    }

    const interval = setInterval(() => {
      setWaveHeights(prev =>
        prev.map(() => {
          if (status === 'thinking') {
            return Math.floor(Math.random() * 8) + 4; // slow computing pulses
          } else if (status === 'speaking' || status === 'listening') {
            return Math.floor(Math.random() * 26) + 4; // active talking waves
          }
          return 4;
        })
      );
    }, 100);

    return () => clearInterval(interval);
  }, [status]);

  // Periodic eye blink simulation
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setEyeBlink(true);
      setTimeout(() => setEyeBlink(false), 150);
    }, 4000 + Math.random() * 2000);

    return () => clearInterval(blinkInterval);
  }, []);

  const getStatusText = () => {
    switch (status) {
      case 'thinking': return 'J.A.R.V.I.S. COMPUTING // COGNITIVE SCAN';
      case 'speaking': return 'VOX CHANNELS ENGAGED // EMITTING OUTPUT';
      case 'listening': return 'SYS MIC ACTIVE // READY FOR VOICE DIRECTIVE';
      default: return 'J.A.R.V.I.S. SYSTEM ONLINE // STANDBY';
    }
  };

  // Determine colors based on status
  const getThemeColor = () => {
    if (status === 'listening') return 'var(--color-magenta)'; // Red
    if (status === 'thinking') return 'var(--color-purple)';   // Gold
    return 'var(--color-cyan)';                                // Orange
  };

  return (
    <div className="hologram-container">
      {/* JARVIS Animated Holographic HUD Face */}
      <div 
        className="avatar-circle"
        style={{
          width: '180px',
          height: '180px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}
      >
        {/* Rotating Concentric Rings */}
        <div className="avatar-ring" style={{ borderColor: getThemeColor() }}></div>
        <div className="avatar-ring-outer" style={{ borderColor: getThemeColor(), opacity: 0.15 }}></div>

        {/* Central SVG Cyber-Face */}
        <svg 
          width="130" 
          height="130" 
          viewBox="0 0 140 140"
          style={{ position: 'relative', zIndex: 10 }}
        >
          <defs>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Wireframe Face Outer Contour */}
          <path 
            d="M 25,50 C 25,25 115,25 115,50 C 115,90 95,115 70,120 C 45,115 25,90 25,50 Z" 
            stroke={getThemeColor()} 
            strokeWidth="1.5" 
            fill="none" 
            strokeDasharray="6 3" 
            opacity="0.35"
          />

          {/* Futuristic Target Box HUD Brackets */}
          <path d="M 15,30 L 15,15 L 30,15" stroke={getThemeColor()} strokeWidth="1.5" fill="none" opacity="0.6" />
          <path d="M 125,30 L 125,15 L 110,15" stroke={getThemeColor()} strokeWidth="1.5" fill="none" opacity="0.6" />
          <path d="M 15,110 L 15,125 L 30,125" stroke={getThemeColor()} strokeWidth="1.5" fill="none" opacity="0.6" />
          <path d="M 125,110 L 125,125 L 110,125" stroke={getThemeColor()} strokeWidth="1.5" fill="none" opacity="0.6" />

          {/* Scanning Line Sweep */}
          <line 
            x1="15" 
            y1="70" 
            x2="125" 
            y2="70" 
            stroke="var(--color-green)" 
            strokeWidth="1" 
            opacity="0.25"
            style={{
              animation: 'scanLine 2.5s infinite linear'
            }}
          />

          {/* Wireframe Eyebrows & Reticles */}
          <path d="M 38,42 L 58,45" stroke={getThemeColor()} strokeWidth="2.5" fill="none" filter="url(#glow)" />
          <path d="M 102,42 L 82,45" stroke={getThemeColor()} strokeWidth="2.5" fill="none" filter="url(#glow)" />

          {/* Left Eye HUD */}
          <circle cx="48" cy="54" r="9" stroke={getThemeColor()} strokeWidth="0.8" fill="none" opacity="0.4" />
          <circle 
            cx="48" 
            cy="54" 
            r="4" 
            fill={eyeBlink ? "none" : getThemeColor()} 
            filter="url(#glow)"
            style={{ transition: 'all 0.1s ease' }}
          />

          {/* Right Eye HUD */}
          <circle cx="92" cy="54" r="9" stroke={getThemeColor()} strokeWidth="0.8" fill="none" opacity="0.4" />
          <circle 
            cx="92" 
            cy="54" 
            r="4" 
            fill={eyeBlink ? "none" : getThemeColor()} 
            filter="url(#glow)"
            style={{ transition: 'all 0.1s ease' }}
          />

          {/* Cyber-Nose Bridge */}
          <path d="M 70,48 L 70,82 L 64,88 L 76,88" stroke={getThemeColor()} strokeWidth="1.5" fill="none" opacity="0.5" />

          {/* Speaking Mouth Cyber-Grid */}
          <g transform="translate(42, 98)">
            {waveHeights.map((h, i) => (
              <line 
                key={i}
                x1={i * 8}
                y1={12 - h/2}
                x2={i * 8}
                y2={12 + h/2}
                stroke={status === 'listening' ? 'var(--color-magenta)' : 'var(--color-green)'}
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="url(#glow)"
              />
            ))}
          </g>

          {/* Futuristic Data Ticks */}
          <line x1="70" y1="20" x2="70" y2="28" stroke={getThemeColor()} strokeWidth="1" opacity="0.5" />
          <line x1="20" y1="70" x2="28" y2="70" stroke={getThemeColor()} strokeWidth="1" opacity="0.5" />
          <line x1="120" y1="70" x2="112" y2="70" stroke={getThemeColor()} strokeWidth="1" opacity="0.5" />
        </svg>
      </div>

      {/* JARVIS Dialogue Indicator */}
      <div style={{ textAlign: 'center', marginTop: '10px' }}>
        <h3 style={{ 
          fontFamily: 'var(--font-title)', 
          fontSize: '0.8rem', 
          letterSpacing: '1.5px',
          color: getThemeColor(),
          textShadow: status === 'listening' ? 'var(--glow-magenta)' : status === 'thinking' ? 'var(--glow-purple)' : 'var(--glow-cyan)',
          textTransform: 'uppercase'
        }}>
          {getStatusText()}
        </h3>
        <p style={{ 
          fontFamily: 'var(--font-mono)', 
          fontSize: '0.7rem', 
          color: '#84746b', 
          marginTop: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px'
        }}>
          <Terminal className="w-3.5 h-3.5" />
          TTY0 // MODEL: {activeModel.toUpperCase()}
        </p>
      </div>

      {/* Cybernetic HUD Sub-metrics */}
      <div style={{
        borderTop: '1px solid rgba(255, 85, 0, 0.15)',
        paddingTop: '16px',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontSize: '0.75rem',
        fontFamily: 'var(--font-mono)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#84746b' }}>
          <span>SECURE SHELL GUARD</span>
          <span style={{ color: 'var(--color-green)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Shield className="w-3.5 h-3.5" /> ACTIVE
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#84746b' }}>
          <span>AGENT LOOP RANGE</span>
          <span>MAX 6 CHUNKS</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#84746b' }}>
          <span>BRIDGE FEEDBACK</span>
          <span style={{ color: 'var(--color-cyan)' }}>PORT 8085 // SSE</span>
        </div>
      </div>

      {/* Inline styles for face scanning line animation */}
      <style>{`
        @keyframes scanLine {
          0% { transform: translateY(-35px); opacity: 0; }
          15% { opacity: 0.35; }
          85% { opacity: 0.35; }
          100% { transform: translateY(50px); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

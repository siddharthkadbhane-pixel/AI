import React, { useState, useEffect } from 'react';
import { Folder, File, ArrowLeft, RefreshCw, FileText, FileCode, Play } from 'lucide-react';

interface FileDetail {
  name: string;
  path: string;
  size: number;
  updatedAt: string;
}

interface FileMatrixProps {
  currentPath: string;
  directories: FileDetail[];
  files: FileDetail[];
  onNavigate: (newPath: string) => void;
  onRefresh: () => void;
  onFileAction: (actionType: 'read' | 'summarize', filePath: string) => void;
}

export default function FileMatrix({
  currentPath,
  directories,
  files,
  onNavigate,
  onRefresh,
  onFileAction
}: FileMatrixProps) {
  const [pathInput, setPathInput] = useState(currentPath);

  // Sync state when path updates
  useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  const handlePathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate(pathInput);
  };

  const handleGoUp = () => {
    // Navigate to parent directory
    const parts = currentPath.split(/[/\\]/);
    if (parts.length > 1) {
      parts.pop();
      const parentPath = parts.join('\\') || '.';
      onNavigate(parentPath);
    }
  };

  // Resolve the correct icon based on file extension
  const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (['js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'cs', 'html', 'css'].includes(ext || '')) {
      return <FileCode className="w-4 h-4 text-purple-400" />;
    }
    if (['txt', 'md', 'json', 'yaml', 'ini', 'log'].includes(ext || '')) {
      return <FileText className="w-4 h-4 text-cyan-400" />;
    }
    return <File className="w-4 h-4 text-slate-400" />;
  };

  // Helper to check if file can be processed by AI
  const isAiProcessable = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    return ['txt', 'md', 'json', 'py', 'js', 'ts', 'tsx', 'jsx', 'html', 'css', 'cfg'].includes(ext || '');
  };

  return (
    <div className="file-explorer">
      {/* Search and Navigation Bar */}
      <form onSubmit={handlePathSubmit} className="explorer-header-row">
        <button 
          type="button" 
          onClick={handleGoUp} 
          style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          title="Go Up"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        
        <input
          type="text"
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          className="path-input"
        />

        <button 
          type="button" 
          onClick={onRefresh}
          style={{ background: 'transparent', border: 'none', color: 'var(--color-cyan)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </form>

      {/* Directory Browser List */}
      <div className="explorer-grid">
        {/* Folders */}
        {directories.map((dir) => (
          <div 
            key={dir.name} 
            className="file-item"
            onDoubleClick={() => onNavigate(dir.path)}
          >
            <div className="file-info">
              <Folder className="w-4 h-4 text-cyan-400 fill-cyan-500/10" />
              <span className="file-name is-dir">{dir.name}</span>
            </div>
            <span style={{ fontSize: '0.65rem', color: '#64748b' }}>FOLDER</span>
          </div>
        ))}

        {/* Files */}
        {files.map((file) => (
          <div 
            key={file.name} 
            className="file-item"
          >
            <div className="file-info">
              {getFileIcon(file.name)}
              <span className="file-name">{file.name}</span>
            </div>

            <div className="file-actions">
              <span style={{ fontSize: '0.65rem', color: '#64748b', marginRight: '8px', alignSelf: 'center' }}>
                {Math.round(file.size / 1024 * 10) / 10} KB
              </span>
              
              {isAiProcessable(file.name) && (
                <>
                  <button 
                    onClick={() => onFileAction('read', file.path)} 
                    className="file-action-btn"
                    title="Read File Content"
                  >
                    Read
                  </button>
                  <button 
                    onClick={() => onFileAction('summarize', file.path)} 
                    className="file-action-btn"
                    title="AI Summarize Content"
                  >
                    AI Sum
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

        {directories.length === 0 && files.length === 0 && (
          <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.75rem', padding: '24px 0' }}>
            DIRECTORY IS EMPTY
          </div>
        )}
      </div>
    </div>
  );
}

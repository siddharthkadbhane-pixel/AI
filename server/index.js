import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getLocalOllamaModels, runAgentLoop } from './agent.js';
import { tools } from './tools.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());

// In-memory store for currently running commands that are waiting for approval
let pendingCommands = new Map();

/**
 * Health & Welcome
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'online', system: 'AetherOS Core Bridge active' });
});

/**
 * Retrieve local Ollama models dropdown list
 */
app.get('/api/models', async (req, res) => {
  const models = await getLocalOllamaModels();
  res.json({ success: true, models });
});

/**
 * Fetch current system stats immediately
 */
app.get('/api/stats', async (req, res) => {
  const stats = await tools.getHardwareStats();
  res.json(stats);
});

/**
 * Fetch current process list immediately
 */
app.get('/api/processes', async (req, res) => {
  const list = await tools.getProcessList();
  res.json(list);
});

/**
 * SSE Endpoint: Stream real-time hardware diagnostics
 */
app.get('/api/stream/diagnostics', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders(); // Establish SSE channel

  console.log('[AetherOS Diagnostics] Client connected to live telemetry stream.');

  const sendStats = async () => {
    try {
      const stats = await tools.getHardwareStats();
      const processes = await tools.getProcessList();
      res.write(`data: ${JSON.stringify({ stats, processes })}\n\n`);
    } catch (e) {
      console.warn("SSE Diagnostics send failed:", e.message);
    }
  };

  // Send first telemetry update immediately
  sendStats();

  // Send update every 1.5 seconds
  const interval = setInterval(sendStats, 1500);

  req.on('close', () => {
    console.log('[AetherOS Diagnostics] Client disconnected from telemetry stream.');
    clearInterval(interval);
    res.end();
  });
});

/**
 * Trigger Agent Task Loop
 */
app.post('/api/chat', async (req, res) => {
  const { messages, model } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ success: false, error: 'Invalid messages array.' });
  }

  try {
    const result = await runAgentLoop({
      messages,
      model: model || 'qwen2.5-coder:latest',
      onProgress: (progress) => {
        // Log loop details to terminal
        console.log('[AetherOS Agent Step]:', progress);
      }
    });

    if (result.status === 'requires_approval') {
      // Store the command and assign a temporary ID
      const commandId = `cmd-${Date.now()}`;
      pendingCommands.set(commandId, {
        command: result.command,
        messages, // save state to resume
        model
      });

      return res.json({
        success: true,
        status: 'requires_approval',
        commandId,
        command: result.command,
        thought: result.thought,
        steps: result.steps
      });
    }

    res.json({
      success: true,
      status: 'complete',
      response: result.response,
      steps: result.steps
    });

  } catch (err) {
    console.error('[AetherOS API Error]:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Execute a pending high-risk command after user approval
 */
app.post('/api/approve-command', async (req, res) => {
  const { commandId, approved } = req.body;
  
  if (!commandId || !pendingCommands.has(commandId)) {
    return res.status(404).json({ success: false, error: 'Command not found or expired.' });
  }

  const session = pendingCommands.get(commandId);
  pendingCommands.delete(commandId);

  if (!approved) {
    return res.json({
      success: true,
      status: 'rejected',
      message: 'Command execution rejected by user.'
    });
  }

  try {
    console.log(`[AetherOS Approved Command]: Executing "${session.command}"...`);
    const cmdResult = await tools.runTerminalCommand({ command: session.command });
    
    // Resume agent loop with the result of the approved command
    const resumedMessages = [
      ...session.messages,
      { role: 'assistant', content: `<thought>User approved high-risk command: ${session.command}. Executing command...</thought>` },
      { role: 'user', content: `[Tool Result for 'runTerminalCommand']: ${JSON.stringify(cmdResult)}` }
    ];

    const result = await runAgentLoop({
      messages: resumedMessages,
      model: session.model,
      onProgress: (progress) => {
        console.log('[AetherOS Resumed Agent Step]:', progress);
      }
    });

    res.json({
      success: true,
      status: 'complete',
      response: result.response,
      steps: result.steps
    });
    
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Direct file write endpoint (utility)
 */
app.post('/api/write-file', async (req, res) => {
  const { filePath, content } = req.body;
  const result = await tools.writeFile({ filePath, content });
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`🌌 AetherOS System Bridge listening on port ${PORT}`);
  console.log(`🔗 http://localhost:${PORT}`);
  console.log(`===================================================`);
});

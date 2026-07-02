import { tools, isCommandSafe } from './tools.js';

const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://localhost:11434';

// A detailed System Prompt that defines the AI OS Agent's capabilities and output format
const SYSTEM_PROMPT = `You are AetherOS, a futuristic, fully autonomous Agentic AI Operating System.
You have direct read/write access to the host machine through system tools.
Your goal is to assist the user by running commands, analyzing files, monitoring hardware, and automating tasks.

CRITICAL INSTRUCTIONS:
1. Always analyze before executing. Explain your reasoning in a clear, concise cyberpunk/OS shell style.
2. You can execute multiple tools sequentially to complete a complex task.
3. If you need to search a directory, write a file, run a command, or check diagnostics, use the matching tool.

TOOL CALLING FORMATS:
To run a tool, you MUST include a tool call block in your response. You can use EITHER the XML format OR the JSON format.

XML Format (Recommended):
<thought>Write your step-by-step reasoning here</thought>
<tool_call name="toolName" args='{"arg1": "value1"}'/>

JSON Format:
{
  "thought": "Write your reasoning here",
  "tool": "toolName",
  "args": {
    "arg1": "value1"
  }
}

AVAILABLE TOOLS:
- getHardwareStats: Get CPU load, RAM usage, storage size, and battery life. Args: {}
- readDirectory: List files/folders in a directory. Args: {"dirPath": "path/string"}
- readFile: View text content of a file (limit 200KB). Args: {"filePath": "path/string"}
- writeFile: Create/overwrite a file. Args: {"filePath": "path/string", "content": "text"}
- runTerminalCommand: Execute a shell command. Args: {"command": "string"}
- openApplication: Launch desktop applications. Args: {"appName": "notepad" or "calc" or "chrome" etc.}
- getProcessList: Get active processes running on CPU/RAM. Args: {}
- killProcess: Terminate process. Args: {"pid": number}
- controlApplication: Focus, maximize, minimize, type text, or press keys in a running desktop application window. Args: {"appName": "string", "windowTitle": "string", "keysText": "string", "action": "focus" | "maximize" | "minimize" | "typeText" | "pressKey"}

Safety warning: Any high-risk or destructive terminal command will be caught by guardrails and will require manual user approval on the frontend terminal.
Always explain your actions. If a task is complete, do not call any tools, just give your final report.`;

/**
 * Parses XML-style tool calls
 */
function parseXmlToolCall(text) {
  const thoughtMatch = text.match(/<thought>([\s\S]*?)<\/thought>/i);
  const toolMatch = text.match(/<tool_call\s+name="([^"]+)"\s+args='([^']+)'\s*\/?>/i) 
                  || text.match(/<tool_call\s+name="([^"]+)"\s+args="([^"]+)"\s*\/?>/i);
  
  if (toolMatch) {
    try {
      const name = toolMatch[1];
      const args = JSON.parse(toolMatch[2]);
      return {
        thought: thoughtMatch ? thoughtMatch[1].trim() : '',
        tool: name,
        args
      };
    } catch (e) {
      console.error("Failed to parse XML tool args:", e);
    }
  }
  return null;
}

/**
 * Parses JSON-style tool calls
 */
function parseJsonToolCall(text) {
  // Find JSON block
  const jsonStart = text.indexOf('{');
  const jsonEnd = text.lastIndexOf('}');
  
  if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
    const jsonStr = text.substring(jsonStart, jsonEnd + 1);
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed.tool) {
        return {
          thought: parsed.thought || '',
          tool: parsed.tool,
          args: parsed.args || {}
        };
      }
    } catch (e) {
      // Not a valid tool-call JSON
    }
  }
  return null;
}

/**
 * Runs the stateful Agent reasoning loop
 */
export async function runAgentLoop({ messages, model = 'qwen2.5-coder:latest', onProgress }) {
  // Clone history and insert system prompt
  const ollamaMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...messages
  ];

  let loopCount = 0;
  const maxLoops = 6;
  const agentSteps = [];

  while (loopCount < maxLoops) {
    loopCount++;
    console.log(`[AetherOS Agent] Loop ${loopCount} using model ${model}...`);
    
    let assistantReply = '';

    // Check if the selected model should be routed via OpenRouter
    const isOpenRouterModel = model.includes('free') || model.startsWith('nvidia/');

    if (isOpenRouterModel) {
      const openRouterKey = process.env.OPENROUTER_API_KEY || '';
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openRouterKey}`,
          'HTTP-Referer': 'http://localhost:3005', // Optional OpenRouter tracking
          'X-Title': 'AetherOS'
        },
        body: JSON.stringify({
          model,
          messages: ollamaMessages,
          temperature: 0.1
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OpenRouter failure: ${response.statusText} (${errText})`);
      }

      const resJson = await response.json();
      assistantReply = resJson.choices?.[0]?.message?.content || '';
    } else {
      // Call Ollama chat API
      const response = await fetch(`${OLLAMA_HOST}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: ollamaMessages,
          stream: false,
          options: {
            temperature: 0.1 // Low temperature for highly precise tool execution
          }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Ollama communication failure: ${response.statusText} (${errText})`);
      }

      const resJson = await response.json();
      assistantReply = resJson.message?.content || '';
    }

    console.log(`[AetherOS LLM Output]:\n${assistantReply}\n`);
    
    // Try to parse tool call from output
    const toolCall = parseXmlToolCall(assistantReply) || parseJsonToolCall(assistantReply);
    
    if (toolCall) {
      const { thought, tool, args } = toolCall;
      
      console.log(`[AetherOS Tool Requested]: ${tool} with args:`, args);
      
      // Update progress callback
      if (onProgress) {
        onProgress({
          step: loopCount,
          thought: thought || assistantReply,
          toolCalled: tool,
          args
        });
      }

      // Record steps
      agentSteps.push({
        step: loopCount,
        thought: thought || assistantReply,
        tool,
        args
      });

      // Special case: Guardrail for high-risk commands
      if (tool === 'runTerminalCommand' && !isCommandSafe(args.command)) {
        return {
          status: 'requires_approval',
          steps: agentSteps,
          requiresApproval: true,
          command: args.command,
          thought: thought || 'I need to execute a system command that requires your approval.'
        };
      }

      // Execute tool
      const toolFunc = tools[tool];
      let toolResult;
      
      if (!toolFunc) {
        toolResult = { success: false, error: `Tool '${tool}' does not exist.` };
      } else {
        try {
          toolResult = await toolFunc(args);
        } catch (err) {
          toolResult = { success: false, error: err.message };
        }
      }

      console.log(`[AetherOS Tool Result]:`, toolResult);

      // Append assistant's thoughts/message to history
      ollamaMessages.push({ role: 'assistant', content: assistantReply });
      
      // Append tool result as user/tool response for the model's next turn
      ollamaMessages.push({ 
        role: 'user', 
        content: `[Tool Result for '${tool}']: ${JSON.stringify(toolResult)}` 
      });
      
      // Update progress callback with tool result
      if (onProgress) {
        onProgress({
          step: loopCount,
          toolResult
        });
      }
    } else {
      // No tool called. The agent is giving its final response.
      return {
        status: 'complete',
        steps: agentSteps,
        response: assistantReply
      };
    }
  }

  return {
    status: 'limit_reached',
    steps: agentSteps,
    response: 'Reasoning loop iterations exceeded limit. Task halted to prevent resource exhaustion.'
  };
}

/**
 * Queries the local Ollama instance for installed models
 */
export async function getLocalOllamaModels() {
  const defaultModels = ['nvidia/nemotron-3-ultra-550b-a55b:free'];
  try {
    const response = await fetch(`${OLLAMA_HOST}/api/tags`);
    if (!response.ok) return defaultModels;
    const data = await response.json();
    const ollamaModels = (data.models || []).map(m => m.name);
    return [...ollamaModels, ...defaultModels];
  } catch (err) {
    console.warn("[AetherOS Ollama] Could not fetch local models:", err.message);
    return defaultModels;
  }
}

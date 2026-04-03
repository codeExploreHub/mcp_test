import fetch from 'node-fetch';

// MCP服务器地址
const MCP_URL = 'http://localhost:3000';

// 1. 列出可用工具
async function listTools() {
  console.log('=== 1. 列出可用工具 ===');
  const response = await fetch(`${MCP_URL}/mcp/tools`);
  const data = await response.json();
  console.log('可用工具:', JSON.stringify(data, null, 2));
  console.log('');
}

// 2. 调用本地Ollama模型
async function invokeLocalModel() {
  console.log('=== 2. 调用本地Ollama模型 ===');
  const response = await fetch(`${MCP_URL}/mcp/invoke`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      tool: 'model_invoke',
      params: {
        prompt: '你好，告诉我一个简短的笑话',
        model_type: 'local',
        model_name: 'llama2'
      }
    })
  });
  const result = await response.json();
  console.log('本地模型响应:', JSON.stringify(result, null, 2));
  console.log('');
}

// 3. 调用远程API模型（示例）
async function invokeRemoteModel() {
  console.log('=== 3. 调用远程API模型 ===');
  // 注意：这里需要替换为真实的API密钥
  const apiKey = 'your-openai-api-key';
  
  const response = await fetch(`${MCP_URL}/mcp/invoke`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      tool: 'model_invoke',
      params: {
        prompt: '你好，告诉我一个简短的笑话',
        model_type: 'remote',
        model_name: 'gpt-3.5-turbo',
        api_key: apiKey
      }
    })
  });
  const result = await response.json();
  console.log('远程模型响应:', JSON.stringify(result, null, 2));
  console.log('');
}

// 运行示例
async function runExample() {
  try {
    await listTools();
    await invokeLocalModel();
    // await invokeRemoteModel(); // 取消注释以测试远程模型
  } catch (error) {
    console.error('示例运行出错:', error);
  }
}

runExample();
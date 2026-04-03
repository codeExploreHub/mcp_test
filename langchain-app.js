const { ChatOpenAI } = require('@langchain/openai');
const { ChatOllama } = require('@langchain/ollama');
const { Tool, DynamicTool } = require('@langchain/core/tools');
const { AgentExecutor } = require('@langchain/core/agents');
const { RunnableSequence } = require('@langchain/core/runnables');
const { HumanMessage } = require('@langchain/core/messages');
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

// MCP服务器地址
const MCP_URL = 'http://localhost:3000';

// 1. 发现MCP工具
async function discoverMCPTools() {
  console.log('=== 1. 发现MCP工具 ===');
  const response = await fetch(`${MCP_URL}/mcp/tools`);
  const data = await response.json();
  console.log('发现的工具:', JSON.stringify(data, null, 2));
  return data.tools;
}

// 2. 创建LangChain工具
function createLangChainTools(mcpTools) {
  console.log('\n=== 2. 创建LangChain工具 ===');
  return mcpTools.map(mcpTool => {
    return new DynamicTool({
      name: mcpTool.name,
      description: mcpTool.description,
      func: async (input) => {
        console.log(`调用工具 ${mcpTool.name}，参数:`, input);
        const response = await fetch(`${MCP_URL}/mcp/invoke`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            tool: mcpTool.name,
            params: input
          })
        });
        const result = await response.json();
        console.log(`工具 ${mcpTool.name} 响应:`, JSON.stringify(result, null, 2));
        return JSON.stringify(result);
      }
    });
  });
}

// 3. 初始化模型
function initializeModel(modelType, modelName, apiKey = null) {
  console.log(`\n=== 3. 初始化模型: ${modelType} ${modelName} ===`);
  if (modelType === 'local') {
    return new ChatOllama({
      model: modelName,
      baseUrl: 'http://localhost:11434'
    });
  } else if (modelType === 'remote') {
    return new ChatOpenAI({
      model: modelName,
      apiKey: apiKey
    });
  } else {
    throw new Error('Invalid model type');
  }
}

// 4. 创建和运行代理
async function runAgent(model, tools, userQuery) {
  console.log(`\n=== 4. 运行代理，用户查询: ${userQuery} ===`);
  
  // 简单的工具使用演示
  // 1. 首先让模型决定是否需要使用工具
  const initialResponse = await model.invoke([
    new HumanMessage(`
你是一个助手，你可以使用以下工具：

${tools.map(tool => `${tool.name}: ${tool.description}`).join('\n')}

如果需要使用工具，请以JSON格式输出工具调用信息，格式为：
{"tool_call": {"name": "工具名称", "args": {"参数1": "值1", "参数2": "值2"}}}

如果不需要使用工具，请直接回答用户的问题。

用户问题：${userQuery}
    `)
  ]);
  
  console.log('模型初始响应:', initialResponse.content);
  
  // 2. 检查模型是否需要使用工具
  let finalAnswer = initialResponse.content;
  
  try {
    const toolCall = JSON.parse(initialResponse.content);
    if (toolCall.tool_call) {
      const { name, args } = toolCall.tool_call;
      console.log(`模型决定使用工具: ${name}`);
      
      // 3. 调用工具
      const tool = tools.find(t => t.name === name);
      if (tool) {
        const toolResult = await tool.func(args);
        console.log('工具执行结果:', toolResult);
        
        // 4. 将工具结果返回给模型，获取最终回答
        const finalResponse = await model.invoke([
          new HumanMessage(`
工具执行结果:
${toolResult}

请基于工具执行结果回答用户的问题。
用户问题：${userQuery}
          `)
        ]);
        finalAnswer = finalResponse.content;
      }
    }
  } catch (e) {
    // 如果不是JSON格式，直接使用模型的回答
    console.log('模型直接回答，不需要使用工具');
  }
  
  console.log('\n=== 5. 代理结果 ===');
  console.log('最终回答:', finalAnswer);
  return { output: finalAnswer };
}

// 主函数
async function main() {
  try {
    // 步骤1: 发现MCP工具
    const mcpTools = await discoverMCPTools();
    
    // 步骤2: 创建LangChain工具
    const tools = createLangChainTools(mcpTools);
    
    // 步骤3: 初始化模型
    // 先尝试使用本地模型，如果失败则使用远程模型
    let model;
    try {
      console.log('尝试使用本地Ollama模型...');
      model = initializeModel('local', 'llama2');
      // 测试模型是否可用
      await model.invoke([new HumanMessage('测试')]);
      console.log('本地模型初始化成功');
    } catch (localError) {
      console.log('本地模型初始化失败，使用远程模型:', localError.message);
      // 注意：这里需要替换为真实的API密钥
      const apiKey = 'your-openai-api-key';
      if (apiKey === 'your-openai-api-key') {
        console.log('请在代码中设置真实的OpenAI API密钥');
        return;
      }
      model = initializeModel('remote', 'gpt-3.5-turbo', apiKey);
    }
    
    // 步骤4: 运行代理
    console.log('\n=== 测试1: 不需要工具的查询 ===');
    await runAgent(model, tools, '告诉我一个关于人工智能的笑话');
    
    console.log('\n=== 测试2: 需要工具的查询 ===');
    await runAgent(model, tools, '使用model_invoke工具，让模型给我写一首关于春天的诗，使用本地模型llama2');
    
  } catch (error) {
    console.error('运行出错:', error);
  }
}

main();
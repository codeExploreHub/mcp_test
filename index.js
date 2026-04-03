import express from 'express';
import fetch from 'node-fetch';
import fs from 'fs';

const app = express();
app.use(express.json());

// 工具定义
const tools = {
  model_invoke: JSON.parse(fs.readFileSync('./tools/model_invoke.json', 'utf8')),
  add_numbers: JSON.parse(fs.readFileSync('./tools/add_numbers.json', 'utf8'))
};

// 模型调用处理函数
async function handleModelInvoke(params) {
  const { prompt, model_type, model_name, api_key } = params;

  try {
    if (model_type === 'local') {
      // 调用本地Ollama模型
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: model_name,
          prompt: prompt,
          stream: false
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      const result = await response.json();
      return {
        success: true,
        data: {
          response: result.response
        }
      };
    } else if (model_type === 'remote') {
      // 调用远程API模型（以OpenAI为例）
      if (!api_key) {
        throw new Error('API key is required for remote model');
      }

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${api_key}`
        },
        body: JSON.stringify({
          model: model_name,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.7
        })
      });

      if (!response.ok) {
        throw new Error(`Remote API error: ${response.statusText}`);
      }

      const result = await response.json();
      return {
        success: true,
        data: {
          response: result.choices[0].message.content
        }
      };
    } else {
      throw new Error('Invalid model type');
    }
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

// 加法计算处理函数
async function handleAddNumbers(params) {
  const { num1, num2 } = params;

  try {
    const sum = num1 + num2;
    return {
      success: true,
      data: {
        sum: sum
      }
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

// MCP API 端点
app.get('/mcp/tools', (req, res) => {
  res.json({
    tools: Object.values(tools)
  });
});

app.post('/mcp/invoke', async (req, res) => {
  const { tool, params } = req.body;

  if (!tool || !params) {
    return res.status(400).json({
      success: false,
      error: 'Missing tool or params'
    });
  }

  try {
    let result;
    if (tool === 'model_invoke') {
      result = await handleModelInvoke(params);
    } else if (tool === 'add_numbers') {
      result = await handleAddNumbers(params);
    } else {
      throw new Error('Unknown tool');
    }

    res.json(result);
  } catch (error) {
    res.json({
      success: false,
      error: error.message
    });
  }
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`MCP server running on port ${PORT}`);
  console.log(`Tools available at: http://localhost:${PORT}/mcp/tools`);
  console.log(`Invoke endpoint at: http://localhost:${PORT}/mcp/invoke`);
});

export default app;
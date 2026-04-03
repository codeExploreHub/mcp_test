import json
import requests
from langchain_classic.agents import create_tool_calling_agent, AgentExecutor
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field

# MCP服务器地址
MCP_URL = 'http://localhost:3000'

# 1. 发现MCP工具
def discover_mcp_tools():
    print('=== 1. 发现MCP工具 ===')
    response = requests.get(f'{MCP_URL}/mcp/tools')
    data = response.json()
    print('发现的工具:', json.dumps(data, indent=2, ensure_ascii=False))
    return data['tools']

# 定义工具的输入参数模型
class ModelInvokeArgs(BaseModel):
    prompt: str = Field(description="The prompt to send to the model")
    model_type: str = Field(description="Model type: local (Ollama) or remote (API)")
    model_name: str = Field(description="Model name to use")
    api_key: str = Field(description="API key for remote model (required if model_type is remote)", default=None)

class AddNumbersArgs(BaseModel):
    num1: float = Field(description="The first number")
    num2: float = Field(description="The second number")

# 2. 创建LangChain工具
def create_langchain_tools(mcp_tools):
    print('\n=== 2. 创建LangChain工具 ===')
    tools = []
    
    # 模型调用工具
    def model_invoke_func(prompt: str, model_type: str, model_name: str, api_key: str = None):
        params = {
            'prompt': prompt,
            'model_type': model_type,
            'model_name': model_name
        }
        if api_key:
            params['api_key'] = api_key
        
        print(f'调用工具 model_invoke，参数:', params)
        response = requests.post(f'{MCP_URL}/mcp/invoke', json={
            'tool': 'model_invoke',
            'params': params
        })
        result = response.json()
        print(f'工具 model_invoke 响应:', json.dumps(result, indent=2, ensure_ascii=False))
        return json.dumps(result, ensure_ascii=False)
    
    # 加法计算工具
    def add_numbers_func(num1: float, num2: float):
        params = {
            'num1': num1,
            'num2': num2
        }
        
        print(f'调用工具 add_numbers，参数:', params)
        response = requests.post(f'{MCP_URL}/mcp/invoke', json={
            'tool': 'add_numbers',
            'params': params
        })
        result = response.json()
        print(f'工具 add_numbers 响应:', json.dumps(result, indent=2, ensure_ascii=False))
        return json.dumps(result, ensure_ascii=False)
    
    # 创建模型调用工具
    model_invoke_tool = StructuredTool(
        name='model_invoke',
        func=model_invoke_func,
        description='Invoke a language model with a prompt',
        args_schema=ModelInvokeArgs
    )
    tools.append(model_invoke_tool)
    
    # 创建加法计算工具
    add_numbers_tool = StructuredTool(
        name='add_numbers',
        func=add_numbers_func,
        description='Calculate the sum of two numbers',
        args_schema=AddNumbersArgs
    )
    tools.append(add_numbers_tool)
    
    return tools

# 3. 初始化模型
def initialize_model(model_type, model_name, api_key=None):
    print(f'\n=== 3. 初始化模型: {model_type} {model_name} ===')
    if model_type == 'local':
        return ChatOllama(
            model=model_name,
            base_url='http://localhost:11434'
        )
    elif model_type == 'remote':
        return ChatOpenAI(
            model=model_name,
            api_key=api_key
        )
    else:
        raise ValueError('Invalid model type')

# 4. 创建和运行代理
async def run_agent(model, tools, user_query):
    print(f'\n=== 4. 运行代理，用户查询: {user_query} ===')
    
    # 创建提示模板
    system_message = "你是一个助手，你可以使用以下工具：\n\n{tools}\n\n当你需要使用model_invoke工具时，你必须提供以下参数：\n- prompt: 提示词\n- model_type: 模型类型，必须是'local'\n- model_name: 模型名称，使用'qwen3:4b'\n\n当你收到工具执行结果后，你必须基于结果给出最终回答。\n\n如果不需要使用工具，请直接回答用户的问题。"
    prompt = ChatPromptTemplate.from_messages([
        ("system", system_message),
        ("user", "{input}"),
        ("placeholder", "{agent_scratchpad}")
    ])
    
    # 创建工具调用代理
    agent = create_tool_calling_agent(model, tools, prompt)
    agent_executor = AgentExecutor(agent=agent, tools=tools, verbose=True)
    
    # 运行代理
    result = await agent_executor.ainvoke({
        "input": user_query,
        "tools": "\n".join([f"{tool.name}: {tool.description}" for tool in tools])
    })
    
    print('\n=== 5. 代理结果 ===')
    print('最终回答:', result['output'])
    return result

# 主函数
async def main():
    try:
        # 步骤1: 发现MCP工具
        mcp_tools = discover_mcp_tools()
        
        # 步骤2: 创建LangChain工具
        tools = create_langchain_tools(mcp_tools)
        
        # 步骤3: 初始化模型
        # 先尝试使用本地模型，如果失败则使用远程模型
        model = None
        try:
            print('尝试使用本地Ollama模型...')
            model = initialize_model('local', 'qwen3:4b')
            # 测试模型是否可用
            await model.ainvoke([HumanMessage('测试')])
            print('本地模型初始化成功')
        except Exception as local_error:
            print(f'本地模型初始化失败，使用远程模型: {local_error}')
            # 注意：这里需要替换为真实的API密钥
            api_key = 'your-openai-api-key'
            if api_key == 'your-openai-api-key':
                print('请在代码中设置真实的OpenAI API密钥')
                return
            model = initialize_model('remote', 'gpt-3.5-turbo', api_key)
        
        # 步骤4: 运行代理
        print('\n=== 测试1: 不需要工具的查询 ===')
        await run_agent(model, tools, '告诉我一个关于人工智能的笑话')
        
        print('\n=== 测试2: 需要工具的查询 ===')
        await run_agent(model, tools, '使用model_invoke工具，让模型给我写一首关于春天的诗，使用本地模型llama2')

        print('\n=== 测试3: 需要工具的查询 ===')
        await run_agent(model, tools, '计算123加上456等于多少')
        
    except Exception as error:
        print(f'运行出错: {error}')

# 运行主函数
if __name__ == '__main__':
    import asyncio
    asyncio.run(main())
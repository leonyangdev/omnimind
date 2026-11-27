import os
from openai import OpenAI

client = OpenAI(api_key=os.environ.get("SILICONFLOW_API_KEY"),
                base_url="https://api.siliconflow.cn/v1")
response = client.chat.completions.create(
    model='deepseek-ai/DeepSeek-V4.1-Flash',
    messages=[
        {"role": "user",
        "content": "你是谁？"}
    ],
    stream=True
)

for chunk in response:
    if not chunk.choices:
        continue
    if chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)
    reasoning = getattr(chunk.choices[0].delta, 'reasoning_content', None)
    if reasoning:
        print(reasoning, end="", flush=True)

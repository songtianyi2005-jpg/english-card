import csv
import json
import os
import time

import requests
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()
url = os.environ.get("SUPABASE_URL")
key = os.environ.get("SUPABASE_KEY")
API_KEY = os.environ.get("DEEPSEEK_API_KEY")

if not url or not key or not API_KEY:
    print("错误：未找到 Supabase 或 DeepSeek 配置，请检查 .env 文件！")
    exit()

supabase=create_client(url, key)
API_URL = "https://api.deepseek.com/chat/completions"


def get_word_info(word, existing_example=""):
    """调用 AI 获取信息，根据是否有原句智能调整 Prompt"""

    if existing_example:
        # 如果已经有语境了，只求释义，绝不覆盖原句
        prompt = f"""请结合以下英文语境，为单词/词组 '{word}' 生成在当前语境中的精准的中文释义，不要通用的字典释义。
    英文语境："{existing_example}"
    请严格按照以下 JSON 格式输出，不要包含其他内容：
    {{"meaning": "结合语境的中文释义"}}
    """
    else:
        # 如果没有语境，让 AI 自己造句
        prompt = f"""请为英文词汇或词组 '{word}' 生成中文释义和一个简单的英文例句。
    注意：meaning 必须是中文，example 必须是全英文的句子。
    请严格按照以下 JSON 格式输出，不要包含其他内容：
    {{"meaning": "中文的释义", "example": "英文的例句"}}
    """
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    data = {
        "model": "deepseek-chat",
        "messages":[{"role": "user", "content": prompt}],
        "response_format": {"type": "json_object"}
    }
    try:
        response = requests.post(API_URL, headers=headers, json=data)
        response.raise_for_status()
        result = response.json()
        content = result["choices"][0]["message"]["content"]
        info = json.loads(content)
        return info.get("meaning", ""), info.get("example", "")
    except Exception as e:
        print(f'请求AI失败：{e}')
        return "", ""

def main():
    print("🔍 正在从云端数据库扫描需要补充的词汇...")

    # 2. 从 Supabase 查询 meaning 为空或 null 的数据
    # 注意：如果有的词 meaning 是空字符串 ""，用 eq("meaning", "") 查
    try:
        response = supabase.table("words").select("*").eq("meaning", "").execute()
        empty_words = response.data
    except Exception as e:
        print(f"❌ 查询数据库失败：{e}")
        return

    if not empty_words:
        print("🎉 太棒了，数据库里所有词汇都已经有释义了！")
        return

    print(f"找到 {len(empty_words)} 个需要补充的词汇。开始请求 AI...\n")

    updated_count = 0
    for row in empty_words:
        if not row.get("meaning"):
            word = row["word"]
            print(f'正在向AI请求{word}的信息...')
            existing_example = row.get("example", "")

            meaning, ai_example = get_word_info(word, existing_example)

            if meaning:
                # 准备要更新的数据
                update_data = {"meaning": meaning}

                # 如果原来没有例句，才把 AI 生成的例句存进去
                if not existing_example and ai_example:
                    update_data["example"] = ai_example
                try:
                    supabase.table("words").update(update_data).eq("word", word).execute()
                    updated_count += 1
                    print(f' -> 成功：{meaning} | {ai_example}')
                except Exception as e:
                    print(f' ❌ 写入数据库失败：{e}')
            else:
                print("  ⚠️ 跳过，AI 未返回有效内容。")
            time.sleep(1)
    print(f'\n完成！共更新了{updated_count}个单词。')

if __name__ == '__main__':
    main()

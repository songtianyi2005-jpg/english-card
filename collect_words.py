import csv
import re
import os
import time
from datetime import datetime
import pyperclip
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

url = os.environ.get("SUPABASE_URL")
key = os.environ.get("SUPABASE_KEY")
if not url or not key:
    print("错误：未找到 Supabase 配置，请检查 .env 文件！")
    exit()

supabase = create_client(url, key)

# \s 代表匹配空格，把长度上限放大到 50 个字符
WORD_RE = re.compile(r"^[A-Za-z][A-Za-z\s'-]{1,50}$")

def main():
    print("🚀 已启动云同步监控！")
    print("复制英文单词试试，按 Ctrl+C 退出。")

    last_text = ""

    while True:
        try:
            text = pyperclip.paste().strip()
            if text and text != last_text:
                last_text = text
                word = text.lower()
                if WORD_RE.match(word):
                    res = supabase.table("words").select("word").eq("word", word).execute()

                    if len(res.data) > 0:
                        print(f"⏭️ 已存在，跳过：{word}")
                    else:
                        # 4. 组装新数据（默认今天复习，间隔为1）
                        today = datetime.now().date().isoformat()
                        new_data = {
                            "word": word,
                            "time": datetime.now().isoformat(timespec="seconds"),
                            "meaning": "",
                            "example": "",
                            "next_review": today,
                            "interval": 1
                        }
                        # 5. 插入云端数据库
                        supabase.table("words").insert(new_data).execute()
                        print(f"✅ 已同步到云端：{word}")
            time.sleep(0.8)
        except KeyboardInterrupt:
            print("\n已退出。")
            break
        except Exception as e:
            print(f'出错了：{e}')
            time.sleep(2)

if __name__ == '__main__':
    main()
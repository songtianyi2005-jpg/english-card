# English Card 划词收集与复习工具

一个用于英语学习的自托管工具：在网页上划词后，结合单词所在句子的真实语境，调用 DeepSeek 生成贴切的中文释义，并可将单词、例句和释义一键存入 Supabase 数据库；随后通过 Streamlit 复习页面进行每日单词复习。

项目由两部分组成：

- **浏览器插件（`extension/`）**：在网页中划词、显示释义面板、手动加入学习库
- **Streamlit 复习前端（`app.py`）**：从 Supabase 读取单词，按记忆算法安排复习、播放发音、标记“记住了 / 忘记了”、删除已掌握单词

---

## 一、浏览器插件功能说明

插件适用于 Microsoft Edge（基于 Chromium 的浏览器也可加载使用）。

### 功能流程

1. 在英文网页上选中一个英文单词或词组
2. 页面出现「🔍 解释这个单词」按钮
3. 点击按钮后，插件会抓取该单词所在的原句作为语境，调用 DeepSeek API 生成符合当前语境的中文释义
4. 弹出释义面板，显示单词、语境释义和原文例句
5. 如果确认要学习这个单词，点击「➕ 加入学习库」
6. 插件将 **单词、原句、释义、时间、下次复习日期、间隔** 一并写入 Supabase 的 `words` 表
7. 之后可以在 Streamlit 复习页面中逐词复习，并根据「忘记了 / 记住了」更新后续复习安排

---

## 二、前提配置

在使用浏览器插件前，需要准备：

### 1. Edge 浏览器

无需安装额外运行环境，直接通过“加载解压缩的扩展”方式加载 `extension/` 文件夹。

### 2. Supabase 数据库

在 Supabase 中准备一张名为 `words` 的表，字段与插件写入保持一致：

| 字段 | 说明 |
| --- | --- |
| `word` | 单词或词组（建议唯一） |
| `time` | 收录时间 |
| `meaning` | 结合语境的中文释义 |
| `example` | 网页上的原文例句 |
| `next_review` | 下次复习日期 |
| `interval` | 复习间隔 |

并获取：

- `SUPABASE_URL`
- `SUPABASE_KEY`（前端使用的 publishable key 或 anon key）

> 注意：如果项目公开到 GitHub，请不要直接提交自己的真实密钥；使用者应填写自己的 Supabase 项目和 DeepSeek Key。

### 3. DeepSeek API Key

需要准备一个以 `sk-` 开头的 DeepSeek API Key，用于生成结合语境的单词释义。

---

## 三、插件配置与安装

### 1. 填写配置

打开 `extension/content.js`，在文件开头的 `CONFIG` 中填写：

```js
const CONFIG = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_KEY: "YOUR_SUPABASE_KEY",
  DEEPSEEK_KEY: "YOUR_DEEPSEEK_API_KEY",
  TABLE_NAME: "words",
  DEEPSEEK_MODEL: "deepseek-chat",
  DEEPSEEK_API: "https://api.deepseek.com/chat/completions"
};
```

`DEEPSEEK_KEY` 和 `SUPABASE` 的填写位置示意：

![填写 DeepSeek Key](assets/config-supabase-deepseek-key.png)

保存文件。

### 2. 在 Edge 中加载插件

1. 打开 Edge，地址栏输入：

   ```text
   edge://extensions/
   ```

2. 打开左侧或页面中的「开发人员模式」
3. 点击「加载解压缩的扩展」
4. 选择仓库中的 `extension/` 文件夹
5. 确认插件已出现在扩展列表中

### 3. 刷新测试页面

首次加载或重新加载插件后，需要刷新已经打开的英文网页，插件脚本才会生效。

---

## 四、使用效果

### 1. 划词后显示解释按钮

在英文网页选中单词或词组后，附近会出现「🔍 解释这个单词」按钮。

![划词触发解释按钮](assets/step1-select-word.png)

### 2. 查看结合语境的释义

点击按钮后，插件会抓取单词所在原句，向 DeepSeek 请求符合当前语境的中文释义，并在面板中展示单词、释义和原文语境。

![AI 语境释义面板](assets/step2-ai-meaning.png)

### 3. 加入学习库

确认释义后点击「➕ 加入学习库」，插件会把单词、原句和释义写入 Supabase。保存成功后会显示提示。

![保存成功提示](assets/step3-save-success.png)

写入数据库后，该单词会自动出现在 Streamlit 复习页面中，供后续每日复习使用。

---

## 五、与 Streamlit 复习页面的关系

浏览器插件只负责：

- 划词
- 结合语境生成释义
- 手动确认后写入 Supabase

Streamlit 前端 `app.py` 负责后续复习：

- 逐个展示单词卡片
- 播放单词发音
- 保留原文例句和语境释义
- 根据「忘记了 / 记住了」更新复习间隔和下次复习日期
- 掌握后可删除单词

插件与 Streamlit 之间不需要直接通信，统一通过 Supabase 的 `words` 表共享数据。

![Streamlit 复习页面](assets/step4-review-page.png)

### 跨设备复习（手机 / 平板 / 电脑）

Streamlit 复习页面本质上是运行在服务端的 Web 网页。只要 `app.py` 启动并对外可访问（例如部署到 Streamlit Community Cloud、服务器或其他托管平台），手机、平板和电脑都可以通过浏览器打开同一个复习页面。

因此可以形成这样的跨端使用流程：

- 在电脑浏览器里用插件划词，结合语境生成释义并存入 Supabase
- 在手机或平板浏览器中打开 Streamlit 复习页面，直接复习同一份学习库
- 复习结果（忘记了 / 记住了）同样写回 Supabase，各端数据保持一致

如果在云端部署 `app.py`，记得在部署平台的环境变量中配置 `SUPABASE_URL` 和 `SUPABASE_KEY`，而不要依赖本地的 `.env` 文件。

---

## 六、备选方案：不依赖浏览器的命令行收集方式

如果不想安装浏览器插件，或者需要在 PDF、桌面软件、本地文档、图片文字识别结果等非网页场景里收集单词，也可以使用仓库中的两个 Python 脚本，通过“剪贴板 + Supabase + Streamlit”完成同样的学习流程。

这种方式与浏览器插件共用同一张 Supabase `words` 表，因此收集的单词同样会在 Streamlit 复习页面中显示。

### 工作流程

1. 本地运行 `collect_words.py`，脚本会持续监听系统剪贴板
2. 在任意地方复制英文单词或词组，脚本自动将其写入 Supabase（此时释义和例句为空）
3. 在终端运行 `ai_fill.py`，脚本扫描数据库中释义为空的单词
4. `ai_fill.py` 调用 DeepSeek API 生成中文释义；如果原记录没有例句，还会补充一个英文例句
5. 补充后的单词直接在 Streamlit 复习页面中参与每日复习

### 前提配置

这两个脚本依赖 `.env` 文件中的配置。

1. 将仓库中的 `.env.example` 复制一份，并重命名为：

   ```text
   .env
   ```

2. 打开 `.env`，填写自己的配置：

   ```env
   SUPABASE_URL=your_supabase_project_url_here
   SUPABASE_KEY=your_supabase_publishable_or_anon_key_here
   DEEPSEEK_API_KEY=your_deepseek_api_key_here
   ```
填写配置位置示意：
![.env配置位置](assets/config-.env-key.png)


3. 确认 `.env` 只保留在本地，不要上传到 GitHub。

> `.env.example` 只包含占位符，用于说明需要填写哪些变量；真实密钥请只写入本地 `.env`。

### 安装依赖

在仓库根目录执行：

```bash
pip install -r requirements.txt
```

`collect_words.py` 需要 `pyperclip`，`ai_fill.py` 需要 `requests`、`python-dotenv` 和 `supabase`，这些已写入 `requirements.txt`。

### 使用步骤

#### 1. 启动剪贴板监听

在终端运行：

```bash
python collect_words.py
```

看到提示后，在任意地方复制英文单词，例如：

```text
abandon
```

脚本会自动检测并将其写入 Supabase。已存在的单词会自动跳过，不会重复插入。

#### 2. 运行 AI 补全释义与例句

收集完一批单词后，在终端运行：

```bash
python ai_fill.py
```

脚本会从 Supabase 中查找 `meaning` 为空的单词：

- 如果记录里已有例句，则只生成结合该例句的中文释义，不会覆盖原句；
- 如果记录里没有例句，则同时生成中文释义和英文例句并写入数据库。

完成后，这些单词就具备了释义和例句，可以在 Streamlit 页面中正常复习。

#### 3. 在 Streamlit 中复习

配置好 Supabase 并运行 `app.py` 后，通过浏览器插件收集的单词和通过命令行脚本收集的单词会进入同一个复习队列，继续使用「忘记了 / 记住了」进行每日复习、听发音、查看例句和删除已掌握单词。

### 与浏览器插件方案的区别

| 方式 | 优点 | 说明 |
| --- | --- | --- |
| 浏览器插件 | 自动抓取网页原句，结合语境生成释义 | 适合网页阅读 |
| `collect_words.py` + `ai_fill.py` | 不依赖浏览器，可处理任意来源的复制文本 | 适合 PDF、桌面应用、本地文档等 |

### 使用限制说明（重要）

- **无划词实时弹窗**：不依赖浏览器的命令行模式没有在其他应用中划词后直接显示翻译页面的功能，只能对想学习的单词进行复制，随后在终端运行 `ai_fill.py` 来直接填充释义。
- **不适合非浏览器场景的在线实时查看翻译**：由于需要终端批处理补全，该模式不适合在浏览器之外划词即时的在线查词。
- **无法识别原句语境**：对于浏览器之外的英文单词，脚本识别不了单词所在的句子，只能翻译单词本身并由 AI 生成新的英文例句。

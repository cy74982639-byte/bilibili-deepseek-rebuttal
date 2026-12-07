# B站评论 DeepSeek 反驳助手

一个 Firefox（也兼容 Chrome / Edge）油猴脚本：在哔哩哔哩网页端选中评论，或点击评论下方的「🤖反驳」按钮，调用 DeepSeek 模型生成反驳回复。

## 安装

1. 安装 [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) 或 [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/)。
2. 打开 [bilibili-deepseek-rebuttal.user.js](./bilibili-deepseek-rebuttal.user.js)，点击 **Raw**，脚本管理器会提示安装。
3. 打开 B 站页面，点击脚本管理器图标 → 「⚙ 设置 DeepSeek API」，填入你自己的 API Key（在 [platform.deepseek.com](https://platform.deepseek.com/api_keys) 获取）。

## 使用

- **选中文字**：选中评论文字后点击浮动的「🤖 AI 反驳」按钮，或按 `Alt+D`。
- **评论按钮**：每条评论（含楼中楼）操作栏末尾的「🤖反驳」按钮。
- 结果面板支持流式输出、切换风格（理性客观 / 幽默调侃 / 犀利尖锐 / 严谨学术 / 温和劝说）、停止、重新生成、一键复制。

## 设置项

| 项目 | 说明 |
| --- | --- |
| API Key | 只保存在本地脚本管理器中，不会上传到任何地方 |
| 模型 | `deepseek-chat`（快速）/ `deepseek-reasoner`（深度思考） |
| 默认风格 | 五种风格可选 |
| 最大字数 | 默认 150 字 |
| 额外要求 | 自定义提示词补充 |

## 说明

- 脚本只会请求 `api.deepseek.com`，首次调用时脚本管理器可能询问跨域权限，选择「总是允许」。
- 提示词已要求模型不进行人身攻击，请文明讨论、遵守社区规范。
- B 站评论区改版可能导致按钮失效，欢迎提 Issue。

## License

MIT

# surge-scripts

个人 Surge 脚本与模块仓库。

## modules/
- `Surge-MCP-Local.sgmodule` — Surge MCP Server 本机模块（127.0.0.1:6171，使用前把 api_key 参数改成自己的随机 key）
- `Surge-MCP.sgmodule` — Surge MCP Server 模块（0.0.0.0 监听版，使用前改 api_key）
- `Surge-MCP-Tailnet.sgmodule` — 只允许指定 Tailscale 节点访问 MCP 端口的入站规则
- `Surge-Loopback.sgmodule` — 回环模块
- `surge-mcp-client.json` — MCP 客户端配置示例（把 REPLACE_WITH_YOUR_API_KEY 换成自己的 key）

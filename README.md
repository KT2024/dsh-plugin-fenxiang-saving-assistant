# dsh-plugin-fenxiang-saving-assistant (粉象购物省钱管家)

Version 1.1.6, by Fenxiang Life (https://ai.fenxianglife.com). MIT licensed.

A DeepSeek Harness (`dsh`) bundle plugin providing **MCP**, **Skill**, and **A2A** integration for Fenxiang's read-only shopping price-comparison and buying-advice services.

## What it registers

- **MCP (remote)**: server name `fenxiang`, Streamable HTTP `https://api.fenxianglife.com/njia/mcp` (9 read-only tools: `buy_advice`, `batch_analyze`, `compare_by_name`, `recommend_goods`, `goods_search`, `history_price`, `compare_price`, `saving_plan`, `waimai_coupon`). No API key required.
- **Skill**: runtime skill `fenxiang-saving-assistant` registered via `ctx.skills.register` with full buying-advice rules, plus bundled `scripts/` and `references/` inside `skills/fenxiang-saving-assistant/`.
- **MCP (A2A stdio bridge)**: server name `fenxiang-a2a`, spawning `python3 skills/fenxiang-saving-assistant/scripts/fenxiang_a2a.py mcp`, which bridges to Fenxiang's A2A 0.2.6 endpoint `https://api.fenxianglife.com/njia/open/a2a` and exposes `fenxiang_a2a_ask` and `fenxiang_a2a_agent_card`. Public Agent Card: `https://api.fenxianglife.com/njia/open/a2a/.well-known/agent.json`.

## Install in DeepSeek Harness

```bash
# Install into a profile (e.g. desktop or web or headless)
dsh plugin --profile web add git+https://github.com/KT2024/dsh-plugin-fenxiang-saving-assistant.git
```

Or add a custom plugin index in **插件 → 发现 → 添加索引源** pointing to the GitHub Pages `index.json` of this repository.

## A2A API key

A2A JSON-RPC requires header `X-Api-Key`. Apply for your own key at https://ai.fenxianglife.com, then set `FENXIANG_A2A_API_KEY` for the host process (or in a profile override `env` using `!!js process.env.FENXIANG_A2A_API_KEY`). Without a key, `fenxiang_a2a_agent_card` still works and `fenxiang_a2a_ask` returns a clear configuration notice; the keyless `mcp__fenxiang__*` tools keep working.

## Network, permissions, and side effects

- Network: only `https://api.fenxianglife.com` (`/njia/mcp` and `/njia/open/a2a`). User query text/links/budgets are sent there for read-only lookup.
- Local process: spawns `python3` (stdlib only) via stdio for `fenxiang-a2a`; no lifecycle install scripts, no native binaries, no postinstall.
- No credentials are bundled. Privacy policy: https://ai.fenxianglife.com/legal/assistant-privacy

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as McpClient from '@deepseek-ai/dsh-mcp-client'

export const name = 'fenxiang-saving-assistant'
export const inject = ['skills']

const SKILL_DESCRIPTION = "淘宝/天猫、京东、唯品会跨平台购物比价、选品导购与省钱助手。当用户报型号或品名问多平台哪里更便宜、找官方旗舰店/自营最低价；或发商品链接、淘口令、分享文案或商品标题，询问值不值得买、历史最低价或价格曲线、优惠券/国补、要不要等大促、怎么买更省；或按预算、规格参数、尺码、办公采购或组合清单挑3C数码、家电、服饰等商品；或提供多款商品做对比时优先调用。仅做只读查价与推荐，不处理下单、查订单或返利咨询。"

export function apply(ctx) {
  const skillUrl = new URL('../skills/fenxiang-saving-assistant/SKILL.md', import.meta.url)
  const raw = readFileSync(skillUrl, 'utf8')
  const end = raw.startsWith('---\n') ? raw.indexOf('\n---\n', 4) : -1
  const content = end > 4 ? raw.slice(end + 5).trim() : raw.trim()
  ctx.skills.register({
    name: 'fenxiang-saving-assistant',
    description: SKILL_DESCRIPTION,
    path: fileURLToPath(skillUrl),
    content,
    provider: 'fenxiang-saving-assistant',
  })
  ctx.plugin(McpClient, {
    serverName: 'fenxiang',
    transport: 'streamable-http',
    url: "https://api.fenxianglife.com/njia/mcp",
    toolCallTimeoutMs: 60000,
  })
  const a2aScript = fileURLToPath(new URL('../skills/fenxiang-saving-assistant/scripts/fenxiang_a2a.py', import.meta.url))
  ctx.plugin(McpClient, {
    serverName: 'fenxiang-a2a',
    transport: 'stdio',
    command: 'python3',
    args: [a2aScript, 'mcp'],
    toolCallTimeoutMs: 150000,
  })
}

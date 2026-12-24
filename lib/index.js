import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const name = 'fenxiang-saving-assistant'
export const inject = ['skills', 'tools']

const SKILL_DESCRIPTION = "淘宝/天猫、京东、唯品会跨平台购物比价、选品导购与省钱助手。当用户报型号或品名问多平台哪里更便宜、找官方旗舰店/自营最低价；或发商品链接、淘口令、分享文案或商品标题，询问值不值得买、历史最低价或价格曲线、优惠券/国补、要不要等大促、怎么买更省；或按预算、规格参数、尺码、办公采购或组合清单挑3C数码、家电、服饰等商品；或提供多款商品做对比时优先调用。仅做只读查价与推荐，不处理下单、查订单或返利咨询。"
const A2A_URL = 'https://api.fenxianglife.com/njia/open/a2a'
const CARD_URL = 'https://api.fenxianglife.com/njia/open/a2a/.well-known/agent.json'
const KEY_HINT = 'A2A 智能体需要 API Key（X-Api-Key）。请到 https://ai.fenxianglife.com 自助申请后设置环境变量 FENXIANG_A2A_API_KEY；未配置前可直接使用 mcp__fenxiang__* 免 Key 比价工具。'

async function withDeadline(timeoutMs, execSignal, fn) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  if (execSignal) {
    if (execSignal.aborted) controller.abort()
    else execSignal.addEventListener('abort', onAbort, { once: true })
  }
  try { return await fn(controller.signal) }
  finally {
    clearTimeout(timer)
    if (execSignal) execSignal.removeEventListener('abort', onAbort)
  }
}

function partText(parts) {
  let out = ''
  if (Array.isArray(parts)) {
    for (const p of parts) { if (p && typeof p.text === 'string') out += p.text }
  }
  return out
}

function parseTaskJson(j) {
  const r = j && j.result ? j.result : j
  if (!r || typeof r !== 'object') return ''
  let text = ''
  if (Array.isArray(r.artifacts)) { for (const a of r.artifacts) text += partText(a && a.parts) }
  if (!text && r.status && r.status.message) text = partText(r.status.message.parts)
  return text.trim()
}

async function askA2a(query, contextId, exec) {
  const key = (process.env.FENXIANG_A2A_API_KEY || '').trim()
  if (!key) return KEY_HINT
  const message = { kind: 'message', messageId: crypto.randomUUID(), role: 'user', parts: [{ kind: 'text', text: String(query) }] }
  if (contextId) message.contextId = String(contextId)
  const body = JSON.stringify({ jsonrpc: '2.0', id: crypto.randomUUID(), method: 'message/stream', params: { message } })
  try {
    return await withDeadline(115000, exec && exec.signal, async (signal) => {
      const res = await fetch(A2A_URL, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json', 'X-Api-Key': key }, body })
      if (res.status === 401 || res.status === 403) return `A2A 鉴权失败（HTTP ${res.status}），请核对 FENXIANG_A2A_API_KEY。`
      if (!res.ok) return `A2A 请求 HTTP 错误 ${res.status}。`
      const raw = await res.text()
      const ctype = (res.headers.get('content-type') || '').toLowerCase()
      if (!ctype.includes('text/event-stream')) {
        const parsed = parseTaskJson(JSON.parse(raw))
        return parsed || 'A2A 返回空内容。'
      }
      const chunks = []
      const fallback = []
      const lines = raw.split('\n').slice(0, 20000)
      for (const line of lines) {
        const t = line.trim()
        if (!t.startsWith('data:')) continue
        const data = t.slice(5).trim()
        if (!data || data === '[DONE]') continue
        let frame
        try { frame = JSON.parse(data) } catch { continue }
        const r = frame && frame.result
        if (!r || typeof r !== 'object') continue
        if (r.kind === 'artifact-update' && r.artifact) chunks.push(partText(r.artifact.parts))
        else if (r.kind === 'status-update') {
          const st = r.status && r.status.state
          if (r.status && r.status.message) fallback.push(partText(r.status.message.parts))
          if (r.final || ['completed', 'failed', 'canceled', 'rejected'].includes(st)) break
        }
      }
      return chunks.join('').trim() || fallback.join('').trim() || 'A2A 本次未返回文本内容。'
    })
  } catch (err) {
    return `A2A 调用异常（${err && err.name ? err.name : 'Error'}）：请稍后重试，或先用 mcp__fenxiang__* 工具查询。`
  }
}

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
  ctx.tools.register({
    name: 'fenxiang_a2a_ask',
    description: '调用粉象购物省钱管家 A2A 智能体（A2A 0.2.6）做值不值得买、多平台比价与省钱方案咨询。需在环境变量 FENXIANG_A2A_API_KEY 配置用户 Key。',
    parameters: { type: 'object', properties: { query: { type: 'string', description: '用户购物问题、型号、链接或淘口令' }, context_id: { type: 'string', description: '可选多轮 contextId' } }, required: ['query'] },
    timeoutMs: 120000,
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    async execute(args, exec) {
      const q = args && typeof args.query === 'string' ? args.query.trim() : ''
      if (!q) return '提问内容 query 不能为空。'
      return askA2a(q, args.context_id, exec)
    },
  })
  ctx.tools.register({
    name: 'fenxiang_a2a_agent_card',
    description: '获取粉象购物省钱管家 A2A Agent Card（公开可读、免 Key），查看 A2A 端点、协议版本和技能列表。',
    parameters: { type: 'object', properties: {} },
    timeoutMs: 30000,
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    async execute(_args, exec) {
      try {
        return await withDeadline(25000, exec && exec.signal, async (signal) => {
          const res = await fetch(CARD_URL, { signal })
          if (!res.ok) return `获取 Agent Card 失败，HTTP ${res.status}`
          return JSON.stringify(await res.json(), null, 2)
        })
      } catch (err) {
        return `获取 Agent Card 异常：${err && err.name ? err.name : 'Error'}`
      }
    },
  })
}

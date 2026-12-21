import { BoothData, ProductItem } from '../types/pureexpo';

export interface QuoteDraft {
  sku: string;
  productName: string;
  quantity: number;
  unitMin: number;
  unitMax: number;
  discountRate: number;
  totalMin: number;
  totalMax: number;
  leadTime: string;
  stockStatus: string;
}

export interface AgentTurnContext {
  selectedSku: string | null;
  quantity: number | null;
  awaitingQuantity: boolean;
}

export interface AgentTurnResult {
  reply: string;
  nextContext: AgentTurnContext;
  quote?: QuoteDraft;
  matchedRuleTrigger?: string;
}

export function parsePriceRange(priceStr: string): { min: number; max: number } | null {
  const nums = priceStr.replace(/,/g, '').match(/\d{3,}/g);
  if (!nums || nums.length === 0) return null;
  const min = Number(nums[0]);
  const max = nums[1] ? Number(nums[1]) : min;
  if (!Number.isFinite(min) || min <= 0) return null;
  return { min, max: Math.max(min, max) };
}

function findMentionedProduct(booth: BoothData, query: string): ProductItem | null {
  const q = query.toLowerCase();
  for (const p of booth.products) {
    if (
      q.includes(p.sku.toLowerCase()) ||
      q.includes(p.name.toLowerCase()) ||
      q.includes(p.category.toLowerCase())
    ) {
      return p;
    }
  }
  return null;
}

function extractQuantity(text: string): number | null {
  // Match "3台", "5 sets", "10套", "qty 4", "买 2 个", or standalone small integer
  const explicit = text.match(/(\d{1,3})\s*(台|套|件|个|units?|sets?|pcs?)/i);
  if (explicit) return Math.max(1, Math.min(500, Number(explicit[1])));
  const qtyKw = text.match(/(?:qty|quantity|数量)\s*[:：]?\s*(\d{1,3})/i);
  if (qtyKw) return Math.max(1, Math.min(500, Number(qtyKw[1])));
  const standalone = text.trim().match(/^(\d{1,3})$/);
  if (standalone) return Math.max(1, Math.min(500, Number(standalone[1])));
  return null;
}

export function computeQuoteDraft(product: ProductItem, quantity: number): QuoteDraft | null {
  const parsed = parsePriceRange(product.priceRange);
  if (!parsed) return null;
  const discountRate = quantity >= 10 ? 0.1 : quantity >= 3 ? 0.05 : 0;
  const factor = 1 - discountRate;
  return {
    sku: product.sku,
    productName: product.name,
    quantity,
    unitMin: parsed.min,
    unitMax: parsed.max,
    discountRate,
    totalMin: Math.round(parsed.min * quantity * factor),
    totalMax: Math.round(parsed.max * quantity * factor),
    leadTime: quantity >= 6 ? `${product.leadTime}（建议提前锁产）` : product.leadTime,
    stockStatus: product.stockStatus,
  };
}

export function runAgentTurn(
  booth: BoothData,
  userMessage: string,
  prevCtx: AgentTurnContext,
  lang: 'zh' | 'en' = 'zh'
): AgentTurnResult {
  const q = userMessage.trim().toLowerCase();

  // Step 0: Exhibitor-defined deterministic custom prompt rules (highest priority)
  const rules = booth.agent.customRules ?? [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const keywords = rule.trigger
      .split(/[,，|/]/)
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (keywords.length > 0 && keywords.some((kw) => q.includes(kw))) {
      return {
        reply: rule.response,
        nextContext: prevCtx,
        matchedRuleTrigger: rule.trigger,
      };
    }
  }

  const mentioned = findMentionedProduct(booth, userMessage);
  const activeProduct =
    mentioned ??
    booth.products.find((p) => p.sku === prevCtx.selectedSku) ??
    booth.products[0] ??
    null;

  const qty = extractQuantity(userMessage);
  const wantsQuote =
    q.includes('报价') ||
    q.includes('价格') ||
    q.includes('多少钱') ||
    q.includes('预算') ||
    q.includes('quote') ||
    q.includes('price') ||
    q.includes('cost') ||
    q.includes('procurement') ||
    q.includes('采购');

  const wantsHuman =
    q.includes('人工') ||
    q.includes('视频') ||
    q.includes('销售') ||
    q.includes('联系') ||
    q.includes('human') ||
    q.includes('sales') ||
    q.includes('video') ||
    q.includes('call');

  const wantsSpecs =
    q.includes('参数') ||
    q.includes('规格') ||
    q.includes('负载') ||
    q.includes('精度') ||
    q.includes('转速') ||
    q.includes('spec') ||
    q.includes('payload') ||
    q.includes('accuracy');

  const wantsStock =
    q.includes('交期') ||
    q.includes('库存') ||
    q.includes('现货') ||
    q.includes('stock') ||
    q.includes('lead') ||
    q.includes('delivery');

  // Step 1: If we have a product AND a quantity (either explicit now or in quote flow)
  if (activeProduct && qty !== null && (wantsQuote || prevCtx.awaitingQuantity || mentioned || qty > 0)) {
    const quote = computeQuoteDraft(activeProduct, qty);
    if (quote) {
      const discTextZh =
        quote.discountRate > 0 ? `（已按批量采购测算 ${Math.round(quote.discountRate * 100)}% 阶梯折扣）` : '（单价基准，满 3 台可享 5% / 满 10 台可享 10% 参考折扣）';
      const discTextEn =
        quote.discountRate > 0 ? `(includes ${Math.round(quote.discountRate * 100)}% volume discount)` : '(base tier; 5% off ≥3 units, 10% off ≥10 units)';

      const reply =
        lang === 'zh'
          ? `已为您生成 **${activeProduct.name}（${activeProduct.sku}）× ${qty}** 的估算报价单 ${discTextZh}：\n预计总价区间：¥${quote.totalMin.toLocaleString()} – ¥${quote.totalMax.toLocaleString()}\n参考交期：${quote.leadTime} · 当前状态：${quote.stockStatus}\n\n您可以点击下方按钮一键将此报价意向推送给「${booth.onlineSalesRep}」。`
          : `Here is your estimated quote for **${activeProduct.name} (${activeProduct.sku}) × ${qty}** ${discTextEn}:\nEstimated total: ¥${quote.totalMin.toLocaleString()} – ¥${quote.totalMax.toLocaleString()}\nLead time: ${quote.leadTime} · Status: ${quote.stockStatus}\n\nClick below to save this quote directly as a lead for ${booth.onlineSalesRep}.`;

      return {
        reply,
        nextContext: { selectedSku: activeProduct.sku, quantity: qty, awaitingQuantity: false },
        quote,
      };
    }
  }

  // Step 2: User asks for quote/price without specifying quantity yet
  if (wantsQuote && activeProduct) {
    const catalogList = booth.products
      .map((p) => `• ${p.sku} · ${p.name}: ${p.priceRange} (${p.leadTime})`)
      .join('\n');
    const reply =
      lang === 'zh'
        ? `${booth.companyName} 当前产品参考单价如下：\n${catalogList}\n\n请告诉我您关注的 **型号（如 ${activeProduct.sku}）** 和 **预计采购数量（如 5 台）**，我可以直接为您计算阶梯总价并生成报价线索。`
        : `Current reference pricing from ${booth.companyName}:\n${catalogList}\n\nTell me your preferred **SKU (e.g. ${activeProduct.sku})** and **quantity (e.g. 5 units)** and I will calculate a volume-tiered quote.`;

    return {
      reply,
      nextContext: { selectedSku: activeProduct.sku, quantity: null, awaitingQuantity: true },
    };
  }

  // Step 3: Human handoff
  if (wantsHuman) {
    const reply =
      lang === 'zh'
        ? booth.repAvailable
          ? `「${booth.onlineSalesRep}」当前在线，请切换至“视频直播”标签页发起 LiveKit 实时咨询，或在下方留言。`
          : `「${booth.onlineSalesRep}」当前离线，已为您保留当前对话上下文，请在展品规格页提交预约表单或直接继续向我询价。`
        : booth.repAvailable
          ? `${booth.onlineSalesRep} is online now. Switch to the Video tab to start a LiveKit session, or leave a note in the booking form.`
          : `${booth.onlineSalesRep} is currently offline. Feel free to submit a booking request or continue generating a quote here.`;
    return { reply, nextContext: prevCtx };
  }

  // Step 4: Specs
  if (wantsSpecs) {
    const list = booth.products.map((p) => `• ${p.name}（${p.sku}）：${p.specs}`).join('\n');
    return {
      reply:
        lang === 'zh'
          ? `${booth.companyName} 核心产品规格：\n${list}\n\n需要我针对哪款型号估算采购总价吗？直接回复数量即可（例如“3 台”）。`
          : `Core specifications from ${booth.companyName}:\n${list}\n\nReply with a SKU and quantity (e.g. "3 units") for an instant estimate.`,
      nextContext: { selectedSku: activeProduct?.sku ?? null, quantity: null, awaitingQuantity: true },
    };
  }

  // Step 5: Stock / lead time
  if (wantsStock) {
    const list = booth.products.map((p) => `• ${p.sku}：${p.stockStatus} · 交期 ${p.leadTime}`).join('\n');
    return {
      reply:
        lang === 'zh'
          ? `当前库存与交付周期：\n${list}\n\n如需预估多台采购排期，请告诉我预计数量。`
          : `Current stock & lead time:\n${list}\n\nLet me know your expected quantity for a scheduling estimate.`,
      nextContext: { selectedSku: activeProduct?.sku ?? null, quantity: null, awaitingQuantity: true },
    };
  }

  // Default helpful intro pointing to live catalog
  if (booth.products.length === 0) {
    return {
      reply:
        lang === 'zh'
          ? `${booth.companyName} 当前暂未录入产品目录 SKU，请联系管理员在 Exhibitor 后台添加。`
          : `${booth.companyName} has no catalog SKUs yet. Add products in the Exhibitor Portal to enable live quoting.`,
      nextContext: prevCtx,
    };
  }

  return {
    reply:
      lang === 'zh'
        ? `您好！我是 ${booth.agent.name}。目前展位提供 ${booth.products.length} 款产品（主打 ${activeProduct?.name} · ${activeProduct?.sku}）。\n\n您可以询问：产品参数、现货交期，或直接回复如「报价 5 台 ${activeProduct?.sku}」生成多轮估算报价单。`
        : `Hi, I am ${booth.agent.name}. We currently offer ${booth.products.length} SKUs (featured: ${activeProduct?.name} · ${activeProduct?.sku}).\n\nAsk about specs, stock, or say "Quote 5 units of ${activeProduct?.sku}" to build a live estimate.`,
    nextContext: { selectedSku: activeProduct?.sku ?? null, quantity: null, awaitingQuantity: false },
  };
}

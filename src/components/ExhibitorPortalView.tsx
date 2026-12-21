import React, { useState } from 'react';
import {
  Lock,
  Palette,
  Bot,
  Users,
  Send,
  AlertTriangle,
  CheckCircle2,
  PackagePlus,
  Pencil,
  Trash2,
  Plus,
  BarChart3,
  Video,
} from 'lucide-react';
import { AgentOpenness, AgentRule, BoothData, LeadRecord, ProductItem } from '../types/pureexpo';
import { AgentTurnContext, runAgentTurn } from '../utils/quotingAgent';
import { useLang } from '../i18n/LanguageContext';
import { ExhibitorAnalyticsTab } from './ExhibitorAnalyticsTab';
import { LiveVideoRoomModal } from './LiveVideoRoomModal';

interface ExhibitorPortalViewProps {
  booths: BoothData[];
  leads: LeadRecord[];
  onUpdateBooth: (id: string, patch: Partial<BoothData>) => void;
  onSubmitLead: (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'status'>) => void;
}

const ACCENT_SWATCHES = ['#1D4ED8', '#0F766E', '#334155', '#B45309', '#1E40AF', '#7C2D12'];

const EMPTY_PRODUCT: Omit<ProductItem, 'id'> = {
  sku: '',
  name: '',
  category: 'Industrial Equipment',
  specs: '',
  priceRange: '¥100,000 – ¥120,000',
  leadTime: '4 周',
  stockStatus: '现货',
};

export const ExhibitorPortalView: React.FC<ExhibitorPortalViewProps> = ({
  booths,
  leads,
  onUpdateBooth,
  onSubmitLead,
}) => {
  const { lang, t } = useLang();
  const [activeTab, setActiveTab] = useState<'analytics' | 'decoration' | 'catalog' | 'agent' | 'leads'>('analytics');
  const [boothId, setBoothId] = useState<string>(booths[0]?.id ?? '');

  // Product Catalog CRUD state
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [formProd, setFormProd] = useState<Omit<ProductItem, 'id'>>(EMPTY_PRODUCT);

  // Custom Prompt Rules state
  const [newRuleTrigger, setNewRuleTrigger] = useState('');
  const [newRuleResponse, setNewRuleResponse] = useState('');
  const [videoRoomOpen, setVideoRoomOpen] = useState(false);

  // Multi-turn Agent test state
  const [testPrompt, setTestPrompt] = useState('');
  const [testHistory, setTestHistory] = useState<Array<{ role: 'visitor' | 'agent'; text: string; rule?: string }>>([]);
  const [testCtx, setTestCtx] = useState<AgentTurnContext>({
    selectedSku: null,
    quantity: null,
    awaitingQuantity: false,
  });

  const booth = booths.find((b) => b.id === boothId) ?? booths[0];
  if (!booth) return null;

  const customRules = booth.agent.customRules ?? [];

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleTrigger.trim() || !newRuleResponse.trim()) return;
    const nextRule: AgentRule = {
      id: `rule-${Date.now()}`,
      trigger: newRuleTrigger.trim(),
      response: newRuleResponse.trim(),
      enabled: true,
    };
    onUpdateBooth(booth.id, {
      agent: { ...booth.agent, customRules: [...customRules, nextRule] },
    });
    setNewRuleTrigger('');
    setNewRuleResponse('');
  };

  const handleToggleRule = (ruleId: string) => {
    onUpdateBooth(booth.id, {
      agent: {
        ...booth.agent,
        customRules: customRules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
      },
    });
  };

  const handleDeleteRule = (ruleId: string) => {
    onUpdateBooth(booth.id, {
      agent: {
        ...booth.agent,
        customRules: customRules.filter((r) => r.id !== ruleId),
      },
    });
  };

  const maxOffsetX = Math.max(0.5, booth.width / 2 - 1.2);
  const maxOffsetZ = Math.max(0.5, booth.depth / 2 - 1.2);
  const offsetExceeded =
    Math.abs(booth.equipmentOffsetX) > maxOffsetX || Math.abs(booth.equipmentOffsetZ) > maxOffsetZ;

  const boothLeads = leads.filter((l) => l.boothId === booth.id);

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formProd.sku.trim() || !formProd.name.trim()) return;
    if (editingProdId) {
      onUpdateBooth(booth.id, {
        products: booth.products.map((p) =>
          p.id === editingProdId ? { ...formProd, id: editingProdId } : p
        ),
      });
    } else {
      const next: ProductItem = {
        ...formProd,
        id: `p-${Date.now()}`,
      };
      onUpdateBooth(booth.id, {
        products: [...booth.products, next],
      });
    }
    setEditingProdId(null);
    setFormProd(EMPTY_PRODUCT);
  };

  const handleEditProduct = (p: ProductItem) => {
    setEditingProdId(p.id);
    setFormProd({
      sku: p.sku,
      name: p.name,
      category: p.category,
      specs: p.specs,
      priceRange: p.priceRange,
      leadTime: p.leadTime,
      stockStatus: p.stockStatus,
    });
  };

  const handleDeleteProduct = (prodId: string) => {
    onUpdateBooth(booth.id, {
      products: booth.products.filter((p) => p.id !== prodId),
    });
    if (editingProdId === prodId) {
      setEditingProdId(null);
      setFormProd(EMPTY_PRODUCT);
    }
  };

  const handleTestSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    const res = runAgentTurn(booth, testPrompt, testCtx, lang);
    setTestCtx(res.nextContext);
    setTestHistory((prev) => [
      ...prev,
      { role: 'visitor', text: testPrompt.trim() },
      { role: 'agent', text: res.reply.replace(/\*\*/g, ''), rule: res.matchedRuleTrigger },
    ]);
    setTestPrompt('');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500 font-medium">Exhibitor Portal · {t('授权区域经营后台', 'Tenant Workspace')}</p>
          <h1 className="font-display font-bold text-2xl text-slate-900 mt-1">
            {booth.companyName}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-600">{t('切换租户展位', 'Active Booth')}</label>
          <select
            value={booth.id}
            onChange={(e) => {
              setBoothId(e.target.value);
              setEditingProdId(null);
              setFormProd(EMPTY_PRODUCT);
              setTestHistory([]);
              setTestCtx({ selectedSku: null, quantity: null, awaitingQuantity: false });
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          >
            {booths.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.companyName} ({b.tier})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 rounded-lg w-fit mt-5">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'analytics' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          {t('数据看板', 'Analytics')}
        </button>
        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <PackagePlus className="w-3.5 h-3.5" />
          {t('产品目录 CRUD', 'Product Catalog')}
          <span className="font-mono text-slate-500 ml-1 tabular-nums">{booth.products.length}</span>
        </button>
        <button
          onClick={() => setActiveTab('decoration')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'decoration' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          {t('展位装修与边界', 'Decoration')}
        </button>
        <button
          onClick={() => setActiveTab('agent')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'agent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          Agent Studio
        </button>
        <button
          onClick={() => setActiveTab('leads')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'leads' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          {t('线索与数据', 'Leads')}
          <span className="font-mono text-slate-500 ml-1 tabular-nums">{boothLeads.length}</span>
        </button>
      </div>

      <div className="mt-6">
        {/* Analytics Dashboard */}
        {activeTab === 'analytics' && (
          <ExhibitorAnalyticsTab booth={booth} booths={booths} leads={leads} />
        )}

        {/* Product Catalog CRUD */}
        {activeTab === 'catalog' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  {t('已上架产品 SKU（实时同步至 3D 展厅与 AI 报价）', 'Catalog SKUs (synced live to 3D drawer & AI quoting)')}
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">{booth.products.length}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {booth.products.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {t('当前暂无产品 SKU，请在右侧表单新增。', 'No SKUs yet. Use the form on the right to add one.')}
                  </div>
                ) : (
                  booth.products.map((prod) => (
                    <div key={prod.id} className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50/70">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{prod.sku}</span>
                          <span className="text-sm font-semibold text-slate-900 truncate">{prod.name}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{prod.specs}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5 tabular-nums">
                          <span>{prod.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.priceRange}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.leadTime}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.stockStatus}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleEditProduct(prod)}
                          aria-label={t('编辑', 'Edit')}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(prod.id)}
                          aria-label={t('删除', 'Delete')}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  {editingProdId ? t('编辑产品 SKU', 'Edit Product SKU') : t('新增产品 SKU', 'Add Product SKU')}
                </h2>
                {editingProdId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProdId(null);
                      setFormProd(EMPTY_PRODUCT);
                    }}
                    className="text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {t('取消编辑', 'Cancel')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">SKU *</label>
                  <input
                    required
                    value={formProd.sku}
                    onChange={(e) => setFormProd({ ...formProd, sku: e.target.value })}
                    placeholder="NX-R100"
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">{t('分类', 'Category')}</label>
                  <input
                    value={formProd.category}
                    onChange={(e) => setFormProd({ ...formProd, category: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1">{t('产品名称 *', 'Product Name *')}</label>
                <input
                  required
                  value={formProd.name}
                  onChange={(e) => setFormProd({ ...formProd, name: e.target.value })}
                  placeholder={t('例如：NX-R100 重载码垛机器人', 'e.g. NX-R100 Heavy Palletizer')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-slate-600 mb-1">{t('核心规格参数', 'Technical Specs')}</label>
                <input
                  value={formProd.specs}
                  onChange={(e) => setFormProd({ ...formProd, specs: e.target.value })}
                  placeholder={t('负载 100kg · 臂展 2,600mm · IP65', 'Payload 100kg · Reach 2,600mm · IP65')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">{t('参考价格区间（供 AI 报价解析）', 'Price Range (AI quote source)')}</label>
                  <input
                    value={formProd.priceRange}
                    onChange={(e) => setFormProd({ ...formProd, priceRange: e.target.value })}
                    placeholder="¥280,000 – ¥320,000"
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">{t('交期', 'Lead Time')}</label>
                  <input
                    value={formProd.leadTime}
                    onChange={(e) => setFormProd({ ...formProd, leadTime: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1">{t('库存状态', 'Stock Status')}</label>
                <input
                  value={formProd.stockStatus}
                  onChange={(e) => setFormProd({ ...formProd, stockStatus: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 py-2 font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingProdId ? t('保存修改', 'Save Changes') : t('添加到展位目录', 'Add to Catalog')}
              </button>
            </form>
          </div>
        )}

        {/* Decoration */}
        {activeTab === 'decoration' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">{t('授权装修配置', 'Authorized Decoration')}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {t('修改实时同步至 3D Exhibition World。', 'Changes sync live to the 3D Exhibition World.')}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('品牌名称', 'Brand Name')}</label>
                  <input
                    value={booth.companyName}
                    onChange={(e) => onUpdateBooth(booth.id, { companyName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('允许模板', 'Template')}</label>
                  <input
                    value={booth.templateName}
                    onChange={(e) => onUpdateBooth(booth.id, { templateName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('主屏幕展示标题', 'Main Screen Headline')}</label>
                <input
                  value={booth.screenHeadline}
                  onChange={(e) => onUpdateBooth(booth.id, { screenHeadline: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">{t('品牌主色', 'Accent Color')}</label>
                <div className="flex items-center gap-2.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => onUpdateBooth(booth.id, { accentColor: hex })}
                      className={`w-7 h-7 rounded-md cursor-pointer ${
                        booth.accentColor === hex ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="text-xs font-mono text-slate-500 ml-2">{booth.accentColor}</span>
                </div>
              </div>
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">{t('设备局部偏移', 'Local Equipment Offset')}</h3>
                  {offsetExceeded ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {t('越界告警', 'Near / Out of Bounds')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('边界合规', 'Within Bounds')}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1 tabular-nums">
                      <span>X</span>
                      <span className="font-mono">{booth.equipmentOffsetX.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min={-(booth.width / 2)}
                      max={booth.width / 2}
                      step={0.2}
                      value={booth.equipmentOffsetX}
                      onChange={(e) => onUpdateBooth(booth.id, { equipmentOffsetX: Number(e.target.value) })}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1 tabular-nums">
                      <span>Z</span>
                      <span className="font-mono">{booth.equipmentOffsetZ.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min={-(booth.depth / 2)}
                      max={booth.depth / 2}
                      step={0.2}
                      value={booth.equipmentOffsetZ}
                      onChange={(e) => onUpdateBooth(booth.id, { equipmentOffsetZ: Number(e.target.value) })}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <Lock className="w-4 h-4 text-slate-500" />
                <h2 className="font-display font-semibold text-base">{t('官方锁定空间参数（只读）', 'Platform-Locked Bounds')}</h2>
              </div>
              <dl className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs font-mono tabular-nums">
                <div className="px-3.5 py-2.5 flex justify-between bg-slate-50">
                  <dt className="text-slate-500 font-sans">{t('展位编号 / 等级', 'Code / Tier')}</dt>
                  <dd className="text-slate-900 font-semibold">{booth.code} · {booth.tier}</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">{t('占地尺寸', 'Footprint')}</dt>
                  <dd className="text-slate-900">{booth.width}m × {booth.depth}m</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">{t('限高', 'Max Height')}</dt>
                  <dd className="text-slate-900">{booth.height.toFixed(1)} m</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">{t('世界坐标', 'World Pos')}</dt>
                  <dd className="text-slate-900">[{booth.posX.toFixed(1)}, 0.0, {booth.posZ.toFixed(1)}]</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">canMove / canResize</dt>
                  <dd className="text-red-700 font-semibold">false / false</dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {/* Agent Studio */}
        {activeTab === 'agent' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <h2 className="font-display font-semibold text-base text-slate-900">Agent Studio</h2>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'Level 1', desc: t('可视化配置', 'Visual Config') },
                  { id: 'Level 2', desc: 'API / Webhook' },
                  { id: 'Level 3', desc: 'Custom Runtime' },
                ] as Array<{ id: AgentOpenness; desc: string }>).map((lvl) => (
                  <button
                    key={lvl.id}
                    onClick={() => onUpdateBooth(booth.id, { agent: { ...booth.agent, openness: lvl.id } })}
                    className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                      booth.agent.openness === lvl.id ? 'border-[#1D4ED8] bg-[#1D4ED8]/5' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">{lvl.id}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{lvl.desc}</div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('接待员名称', 'Agent Name')}</label>
                  <input
                    value={booth.agent.name}
                    onChange={(e) => onUpdateBooth(booth.id, { agent: { ...booth.agent, name: e.target.value } })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('接待风格', 'Personality')}</label>
                  <input
                    value={booth.agent.personality}
                    onChange={(e) => onUpdateBooth(booth.id, { agent: { ...booth.agent, personality: e.target.value } })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">{t('主动问候语', 'Greeting')}</label>
                <textarea
                  rows={2}
                  value={booth.agent.greeting}
                  onChange={(e) => onUpdateBooth(booth.id, { agent: { ...booth.agent, greeting: e.target.value } })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              {/* Deterministic Custom Prompt Rules */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {t('自定义确定性规则（关键词优先匹配）', 'Custom Prompt Rules (Priority Match)')}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t('多个关键词用逗号分隔，命中时优先于默认目录与报价逻辑回复。', 'Separate trigger keywords with commas. Enabled rules override default responses.')}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{customRules.length}</span>
                </div>

                {customRules.length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {customRules.map((rule) => (
                      <div key={rule.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={() => handleToggleRule(rule.id)}
                              className="accent-[#1D4ED8] cursor-pointer"
                            />
                            <span className={`font-mono font-semibold ${rule.enabled ? 'text-[#1D4ED8]' : 'text-slate-400 line-through'}`}>
                              {rule.trigger}
                            </span>
                          </div>
                          <p className={`mt-1 leading-relaxed ${rule.enabled ? 'text-slate-700' : 'text-slate-400'}`}>
                            {rule.response}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteRule(rule.id)}
                          aria-label={t('删除规则', 'Delete rule')}
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddRule} className="space-y-2 text-xs bg-slate-50 p-3 rounded-md border border-slate-200">
                  <input
                    value={newRuleTrigger}
                    onChange={(e) => setNewRuleTrigger(e.target.value)}
                    placeholder={t('触发关键词（如：质保, warranty, MOQ）', 'Trigger keywords (e.g. warranty, MOQ, CE)')}
                    className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <textarea
                    rows={2}
                    value={newRuleResponse}
                    onChange={(e) => setNewRuleResponse(e.target.value)}
                    placeholder={t('标准回复内容（同步至 3D 展厅 AI 客服）', 'Deterministic response text (synced to 3D showroom)')}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                  >
                    + {t('添加规则', 'Add Rule')}
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900">{t('规则与多轮报价测试台', 'Rules & Multi-Turn Quote Bench')}</h2>
                <button
                  onClick={() => {
                    setTestHistory([]);
                    setTestCtx({ selectedSku: null, quantity: null, awaitingQuantity: false });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {t('清空', 'Clear')}
                </button>
              </div>
              <div className="h-72 overflow-y-auto space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
                {testHistory.length === 0 ? (
                  <p className="text-slate-500">
                    {t('试试输入上方自定义关键词，或“报价” → “5 台”测试多轮报价。', 'Try your custom rule keywords, or "Quote" then "5 units".')}
                  </p>
                ) : (
                  testHistory.map((m, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded whitespace-pre-wrap leading-relaxed ${
                        m.role === 'visitor' ? 'bg-[#1D4ED8] text-white ml-6' : 'bg-white border border-slate-200 text-slate-800 mr-4'
                      }`}
                    >
                      {m.text}
                      {m.rule && (
                        <div className="mt-1 pt-1 border-t border-slate-100 text-[10px] font-mono text-slate-500">
                          {t('命中规则：', 'Matched rule: ')}{m.rule}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleTestSend} className="flex gap-2">
                <input
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder={t('输入关键词、询价或数量...', 'Type keyword, inquiry or quantity...')}
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button type="submit" className="px-3 py-2 bg-[#1D4ED8] text-white rounded-md cursor-pointer">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Leads */}
        {activeTab === 'leads' && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900">{t('商务采购线索记录', 'Business Leads')}</h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono text-slate-500 tabular-nums">{leads.length}</span>
                <button
                  onClick={() => setVideoRoomOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Video className="w-3.5 h-3.5" />
                  {t('发起 LiveKit 视频会谈', 'Open Video Room')}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">{t('展位', 'Booth')}</th>
                    <th className="px-5 py-2.5 font-medium">{t('访客 / 企业', 'Visitor / Org')}</th>
                    <th className="px-5 py-2.5 font-medium">{t('意向摘要', 'Summary')}</th>
                    <th className="px-5 py-2.5 font-medium">{t('来源', 'Source')}</th>
                    <th className="px-5 py-2.5 font-medium text-right">{t('时间', 'Time')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-semibold text-slate-900">{lead.boothCode}</td>
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{lead.visitorName}</div>
                        <div className="text-slate-500">{lead.visitorOrg}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-700 max-w-sm">{lead.interest}</td>
                      <td className="px-5 py-3 text-slate-600">{lead.source}</td>
                      <td className="px-5 py-3 text-right font-mono text-slate-500 tabular-nums">{lead.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {videoRoomOpen && (
        <LiveVideoRoomModal
          booth={booth}
          onClose={() => setVideoRoomOpen(false)}
          onSaveLead={onSubmitLead}
        />
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { X, Building2, CheckCircle2 } from 'lucide-react';
import { BoothData } from '../types/pureexpo';
import { useLang } from '../i18n/LanguageContext';

export interface LeaseReservationPayload {
  companyName: string;
  contactName: string;
  email: string;
  industry: string;
  notes: string;
}

interface LeaseReservationModalProps {
  booth: BoothData;
  onClose: () => void;
  onConfirm: (boothId: string, payload: LeaseReservationPayload) => void;
}

export const LeaseReservationModal: React.FC<LeaseReservationModalProps> = ({
  booth,
  onClose,
  onConfirm,
}) => {
  const { t } = useLang();
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [industry, setIndustry] = useState('工业自动化与智能装备');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const area = Math.round(booth.width * booth.depth);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !contactName.trim() || !email.trim()) return;
    onConfirm(booth.id, {
      companyName: companyName.trim(),
      contactName: contactName.trim(),
      email: email.trim(),
      industry: industry.trim() || '智能制造',
      notes: notes.trim(),
    });
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('展位预约占位申请', 'Booth Lease Reservation')}
    >
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 truncate">
                {t('预约展位占位', 'Reserve Booth Slot')} · {booth.code}
              </h2>
              <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                {booth.tier} · {booth.width}×{booth.depth}m ({area}㎡) · ¥{booth.priceAnnual.toLocaleString()}/yr
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t('关闭弹窗', 'Close modal')}
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900">
                {t('已成功锁定意向占位', 'Slot Reserved Successfully')}
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {t(
                  `展位 ${booth.code} 已实时更新为“意向锁定（Reserved）”状态，相关线索已同步至招商后台与审计日志。`,
                  `Booth ${booth.code} is now marked Reserved in the 3D hall, and your inquiry has been logged to Leads and Audit.`
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              {t('返回 3D 展厅', 'Back to 3D Hall')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-md text-[11px] text-blue-900 leading-relaxed">
              {t(
                '提交后该展位地台与立牌将立即从“招商中”切换为琥珀色“意向锁定”。如需扩大面积或合并相邻展位，可在备注中说明，或在“空间编辑器”中直接扩建合并。',
                'Submitting immediately switches this placeholder from Available to amber Reserved. Mention expansion or merge requests below, or edit directly in World Editor.'
              )}
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('申请企业名称 *', 'Company Name *')}
              </label>
              <input
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={t('例如：华南精密机器人有限公司', 'e.g. Precision Robotics Co.')}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t('联系人 *', 'Contact Name *')}
                </label>
                <input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={t('姓名', 'Full name')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t('行业领域', 'Industry')}
                </label>
                <input
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder={t('所属行业', 'Sector')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('联系邮箱 *', 'Work Email *')}
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('扩建 / 装修备注', 'Expansion or Notes')}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('例如：希望与相邻展位合并打造双开旗舰岛...', 'e.g. Interested in merging with adjacent slot...')}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                {t('取消', 'Cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 py-2 font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
              >
                {t('确认预约占位', 'Confirm Reservation')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

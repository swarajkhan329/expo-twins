import React, { useEffect, useState } from 'react';
import {
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Copy,
  Check,
  FileText,
  Save,
} from 'lucide-react';
import { BoothData, LeadRecord, MeetingRecord } from '../types/pureexpo';
import { useLang } from '../i18n/LanguageContext';

interface LiveVideoRoomModalProps {
  booth: BoothData;
  meeting?: MeetingRecord | null;
  onClose: () => void;
  onSaveLead: (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'status'>) => void;
  onUpdateMeetingNotes?: (meetingId: string, notes: string, markCompleted: boolean) => void;
}

const QUICK_TAGS_ZH = ['确认采购数量', '索取 CAD/STEP 图纸', '需要现场试切', '申请商务报价'];
const QUICK_TAGS_EN = ['Confirmed qty', 'Requested CAD/STEP', 'Site trial needed', 'Formal quote requested'];

export const LiveVideoRoomModal: React.FC<LiveVideoRoomModalProps> = ({
  booth,
  meeting,
  onClose,
  onSaveLead,
  onUpdateMeetingNotes,
}) => {
  const { lang, t } = useLang();
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [notes, setNotes] = useState(
    meeting?.notes ||
      t(
        `[${booth.code} · ${booth.companyName}] 会议议题：${booth.screenHeadline}\n• 客户需求：\n• 推荐型号：\n• 下一步跟进：`,
        `[${booth.code} · ${booth.companyName}] Topic: ${booth.screenHeadline}\n• Requirements:\n• Recommended SKU:\n• Next step:`
      )
  );
  const [visitorName, setVisitorName] = useState('');
  const [visitorOrg, setVisitorOrg] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedLead, setSavedLead] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  const handleAppendTag = (tag: string) => {
    setNotes((prev) => `${prev.trimEnd()}\n• ${tag}`);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(notes);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors inside restricted iframe
    }
  };

  const handleSaveNotes = (endAfter: boolean) => {
    if (meeting && onUpdateMeetingNotes) {
      onUpdateMeetingNotes(meeting.id, notes, endAfter);
    }
    if (!savedLead) {
      onSaveLead({
        boothId: booth.id,
        boothCode: booth.code,
        companyName: booth.companyName,
        visitorName: visitorName.trim() || t('视频会议访客', 'Live Video Visitor'),
        visitorOrg: visitorOrg.trim() || t('一对一线上洽谈', '1:1 Video Session'),
        email: 'video-room@visitor.example',
        interest: notes.replace(/\n/g, ' · ').slice(0, 180),
        source: 'Live Video',
      });
      setSavedLead(true);
    }
    if (endAfter) onClose();
  };

  const quickTags = lang === 'zh' ? QUICK_TAGS_ZH : QUICK_TAGS_EN;
  const waveBars = [18, 32, 48, 28, 56, 40, 24, 38, 20];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('LiveKit 视频咨询会议室', 'LiveKit Video Consultation Room')}
    >
      <div className="w-full max-w-5xl max-h-[90vh] bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col lg:flex-row shadow-xl">
        {/* Left: Video Stage */}
        <div className="flex-1 bg-[#0F172A] text-white flex flex-col min-h-[340px]">
          <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-mono text-slate-400">
                ROOM · booth-{booth.code.toLowerCase()} · LiveKit SFU ({t('模拟', 'Simulated')})
              </div>
              <div className="text-sm font-display font-semibold text-white truncate">
                {booth.companyName} — {booth.onlineSalesRep}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-xs text-slate-300 tabular-nums">{mm}:{ss}</span>
              <button
                onClick={onClose}
                aria-label={t('关闭会议室', 'Close room')}
                className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
            {/* Remote Sales Rep */}
            <div className="sm:col-span-8 bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col items-center justify-between relative overflow-hidden">
              <div className="w-full flex items-center justify-between text-xs text-slate-400">
                <span>{screenSharing ? t('正在共享产品参数与 3D 视口', 'Sharing product specs & 3D viewport') : booth.onlineSalesRep}</span>
                <span className="font-mono">1080p · 30fps</span>
              </div>

              {screenSharing ? (
                <div className="w-full my-4 p-4 rounded-md bg-slate-800/80 border border-slate-700 text-left space-y-2 text-xs">
                  <div className="font-mono text-slate-300">{booth.installedPackageId}@{booth.installedPackageVersion}</div>
                  <div className="text-base font-display font-semibold text-white">{booth.screenHeadline}</div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-700 text-slate-300 tabular-nums">
                    {booth.products.slice(0, 2).map((p) => (
                      <div key={p.id} className="p-2 rounded bg-slate-900/70 border border-slate-700">
                        <div className="font-mono text-blue-400">{p.sku}</div>
                        <div className="text-white mt-0.5 truncate">{p.name}</div>
                        <div className="text-slate-400 mt-0.5">{p.priceRange}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center my-auto py-4">
                  <div
                    className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-display font-bold text-white"
                    style={{ backgroundColor: booth.accentColor }}
                  >
                    {booth.onlineSalesRep.slice(0, 1)}
                  </div>
                  <div className="text-sm font-medium text-white mt-3">{booth.onlineSalesRep}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{booth.industry}</div>
                  {/* Subtle audio level indicator */}
                  <div className="flex items-end gap-1 h-7 mt-4" aria-hidden="true">
                    {waveBars.map((h, i) => (
                      <span
                        key={i}
                        className="w-1 bg-blue-400/80 rounded-full"
                        style={{ height: `${Math.max(6, Math.round((h * ((seconds + i) % 3 === 0 ? 1 : 0.45)) / 2))}px` }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="w-full text-[11px] font-mono text-slate-500 flex justify-between">
                <span>{t('独立媒体面 · 不占 3D 渲染线程', 'Decoupled SFU · Zero 3D frame impact')}</span>
                <span>{booth.code}</span>
              </div>
            </div>

            {/* Local Visitor Tile */}
            <div className="sm:col-span-4 bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col items-center justify-between">
              <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
                <span>{t('本地访客', 'You')}</span>
                <span className="font-mono">{micOn ? 'MIC ON' : 'MUTED'}</span>
              </div>
              <div className="my-auto py-6 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-slate-700 flex items-center justify-center text-base font-semibold text-white">
                  {camOn ? (visitorName.trim().slice(0, 1) || 'V') : <VideoOff className="w-5 h-5 text-slate-400" />}
                </div>
                <p className="text-xs text-slate-300 mt-2.5">
                  {camOn ? t('摄像头预览（模拟）', 'Camera active (simulated)') : t('已关闭摄像头', 'Camera off')}
                </p>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">{t('E2EE 模拟会话', 'Simulated E2EE')}</div>
            </div>
          </div>

          {/* Controls */}
          <div className="px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => setMicOn((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                micOn ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-red-600/90 text-white hover:bg-red-600'
              }`}
            >
              {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              {micOn ? t('静音', 'Mute') : t('取消静音', 'Unmute')}
            </button>
            <button
              onClick={() => setCamOn((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                camOn ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-red-600/90 text-white hover:bg-red-600'
              }`}
            >
              {camOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              {camOn ? t('关摄像头', 'Stop Video') : t('开摄像头', 'Start Video')}
            </button>
            <button
              onClick={() => setScreenSharing((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                screenSharing ? 'bg-[#1D4ED8] text-white' : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5" />
              {screenSharing ? t('停止共享', 'Stop Share') : t('共享规格', 'Share Specs')}
            </button>
            <button
              onClick={() => handleSaveNotes(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium bg-red-600 hover:bg-red-700 text-white cursor-pointer transition-colors"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              {t('结束并保存纪要', 'End & Save Notes')}
            </button>
          </div>
        </div>

        {/* Right: Structured Meeting Notes */}
        <div className="w-full lg:w-[340px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col p-5 gap-3.5 max-h-[50vh] lg:max-h-none overflow-y-auto">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-slate-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-slate-500" />
              {t('会议纪要与线索留存', 'Meeting Notes')}
            </h3>
            <button
              onClick={handleCopySummary}
              className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t('已复制', 'Copied') : t('复制', 'Copy')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              placeholder={t('客户姓名', 'Contact name')}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
            <input
              value={visitorOrg}
              onChange={(e) => setVisitorOrg(e.target.value)}
              placeholder={t('企业名称', 'Company')}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {quickTags.map((tag) => (
              <button
                key={tag}
                onClick={() => handleAppendTag(tag)}
                className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={10}
            className="flex-1 w-full p-3 text-xs leading-relaxed font-sans border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8] resize-none"
          />

          <button
            onClick={() => handleSaveNotes(false)}
            className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savedLead ? t('纪要已同步至线索库', 'Saved to Leads') : t('保存纪要为视频线索', 'Save Notes as Lead')}
          </button>
        </div>
      </div>
    </div>
  );
};

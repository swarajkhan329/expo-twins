import React, { useMemo, useState } from 'react';
import { FileText, Code2, Download, Search } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext';

import readmeMd from '../../docs/README.md?raw';
import archMd from '../../docs/01-system-architecture.md?raw';
import spatialMd from '../../docs/02-spatial-and-scene-spec.md?raw';
import prpMd from '../../docs/03-prp-open-ecosystem-spec.md?raw';
import apiMd from '../../docs/04-capability-agent-and-api-spec.md?raw';
import dbMd from '../../docs/05-database-and-security-design.md?raw';
import uxMd from '../../docs/06-prototype-design-and-ux.md?raw';

import manifestSchema from '../../docs/schemas/prp-manifest.schema.json?raw';
import sceneSchema from '../../docs/schemas/scene.schema.json?raw';
import capSchema from '../../docs/schemas/capability.schema.json?raw';
import exampleManifest from '../../docs/examples/industrial-robot-booth/manifest.json?raw';
import exampleScene from '../../docs/examples/industrial-robot-booth/scene.json?raw';
import exampleInteractions from '../../docs/examples/industrial-robot-booth/interactions.json?raw';

interface DocEntry {
  id: string;
  titleZh: string;
  titleEn: string;
  path: string;
  group: 'Design Docs' | 'JSON Schemas' | 'Reference Examples';
  kind: 'md' | 'json';
  content: string;
}

const DOCS: DocEntry[] = [
  { id: 'readme', titleZh: '00. 文档总索引与原则', titleEn: '00. Index & Principles', path: 'docs/README.md', group: 'Design Docs', kind: 'md', content: readmeMd },
  { id: 'arch', titleZh: '01. 总体系统架构设计', titleEn: '01. System Architecture', path: 'docs/01-system-architecture.md', group: 'Design Docs', kind: 'md', content: archMd },
  { id: 'spatial', titleZh: '02. 空间标准与 Scene Schema', titleEn: '02. Spatial & Scene Schema', path: 'docs/02-spatial-and-scene-spec.md', group: 'Design Docs', kind: 'md', content: spatialMd },
  { id: 'prp', titleZh: '03. PRP 开放生态与认证规范', titleEn: '03. PRP Open Ecosystem Spec', path: 'docs/03-prp-open-ecosystem-spec.md', group: 'Design Docs', kind: 'md', content: prpMd },
  { id: 'api', titleZh: '04. Capability / Agent / API', titleEn: '04. Capability / Agent / API', path: 'docs/04-capability-agent-and-api-spec.md', group: 'Design Docs', kind: 'md', content: apiMd },
  { id: 'db', titleZh: '05. 数据库与安全治理方案', titleEn: '05. Database & Security', path: 'docs/05-database-and-security-design.md', group: 'Design Docs', kind: 'md', content: dbMd },
  { id: 'ux', titleZh: '06. 交互原型设计与验收标准', titleEn: '06. Prototype UX & Acceptance', path: 'docs/06-prototype-design-and-ux.md', group: 'Design Docs', kind: 'md', content: uxMd },
  { id: 's-manifest', titleZh: 'prp-manifest.schema.json', titleEn: 'prp-manifest.schema.json', path: 'docs/schemas/prp-manifest.schema.json', group: 'JSON Schemas', kind: 'json', content: manifestSchema },
  { id: 's-scene', titleZh: 'scene.schema.json', titleEn: 'scene.schema.json', path: 'docs/schemas/scene.schema.json', group: 'JSON Schemas', kind: 'json', content: sceneSchema },
  { id: 's-cap', titleZh: 'capability.schema.json', titleEn: 'capability.schema.json', path: 'docs/schemas/capability.schema.json', group: 'JSON Schemas', kind: 'json', content: capSchema },
  { id: 'e-manifest', titleZh: 'robot-booth/manifest.json', titleEn: 'robot-booth/manifest.json', path: 'docs/examples/industrial-robot-booth/manifest.json', group: 'Reference Examples', kind: 'json', content: exampleManifest },
  { id: 'e-scene', titleZh: 'robot-booth/scene.json', titleEn: 'robot-booth/scene.json', path: 'docs/examples/industrial-robot-booth/scene.json', group: 'Reference Examples', kind: 'json', content: exampleScene },
  { id: 'e-interact', titleZh: 'robot-booth/interactions.json', titleEn: 'robot-booth/interactions.json', path: 'docs/examples/industrial-robot-booth/interactions.json', group: 'Reference Examples', kind: 'json', content: exampleInteractions },
];

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="font-mono text-[0.88em] px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function SimpleMarkdown({ source }: { source: string }) {
  const lines = source.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3);
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      nodes.push(
        <div key={nodes.length} className="my-4 rounded-lg overflow-hidden border border-slate-800 bg-[#0F172A]">
          {lang && (
            <div className="px-4 py-1.5 text-[11px] font-mono text-slate-400 border-b border-slate-800">
              {lang}
            </div>
          )}
          <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed text-slate-100">
            {buf.join('\n')}
          </pre>
        </div>
      );
      continue;
    }

    // Markdown table
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headers = line.split('|').slice(1, -1).map((c) => c.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].split('|').slice(1, -1).map((c) => c.trim()));
        i++;
      }
      nodes.push(
        <div key={nodes.length} className="my-4 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 text-slate-700 align-top leading-relaxed">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith('# ')) {
      nodes.push(
        <h1 key={nodes.length} className="font-display font-bold text-2xl text-slate-900 pb-3 mb-4 border-b border-slate-200">
          {line.slice(2)}
        </h1>
      );
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      nodes.push(
        <h2 key={nodes.length} className="font-display font-bold text-lg text-slate-900 mt-8 mb-3">
          {line.slice(3)}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith('### ')) {
      nodes.push(
        <h3 key={nodes.length} className="font-display font-semibold text-sm text-slate-900 mt-5 mb-2">
          {line.slice(4)}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      nodes.push(
        <blockquote
          key={nodes.length}
          className="my-4 px-4 py-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed space-y-1"
        >
          {qLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered or checklist items
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      nodes.push(
        <ul key={nodes.length} className="my-3 space-y-1.5 pl-5 list-disc text-sm text-slate-700 leading-relaxed">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      nodes.push(
        <ol key={nodes.length} className="my-3 space-y-1.5 pl-5 list-decimal text-sm text-slate-700 leading-relaxed">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.trim() === '') {
      i++;
      continue;
    }

    nodes.push(
      <p key={nodes.length} className="my-2.5 text-sm text-slate-700 leading-relaxed max-w-[78ch]">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div>{nodes}</div>;
}

export const DocsViewer: React.FC = () => {
  const { t } = useLang();
  const [activeId, setActiveId] = useState<string>('readme');
  const [query, setQuery] = useState('');

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOCS;
    return DOCS.filter(
      (d) =>
        d.titleZh.toLowerCase().includes(q) ||
        d.titleEn.toLowerCase().includes(q) ||
        d.path.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q)
    );
  }, [query]);

  const activeDoc = DOCS.find((d) => d.id === activeId) ?? DOCS[0];

  const handleDownload = () => {
    const blob = new Blob([activeDoc.content], {
      type: activeDoc.kind === 'json' ? 'application/json' : 'text/markdown',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeDoc.path.split('/').pop() ?? 'doc';
    a.click();
    URL.revokeObjectURL(url);
  };

  const groups: Array<DocEntry['group']> = ['Design Docs', 'JSON Schemas', 'Reference Examples'];

  const groupLabels: Record<DocEntry['group'], string> = {
    'Design Docs': t('设计文档', 'Design Docs'),
    'JSON Schemas': t('JSON Schema 规范', 'JSON Schemas'),
    'Reference Examples': t('参考示例', 'Reference Examples'),
  };

  return (
    <div className="flex h-[calc(100vh-61px)] overflow-hidden bg-white">
      {/* Left Navigation */}
      <aside className="hidden md:flex w-72 shrink-0 border-r border-slate-200 bg-[#F6F7F9] flex-col">
        <div className="p-4 border-b border-slate-200">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索文档或 Schema...', 'Search docs or schemas...')}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {groups.map((group) => {
            const list = filteredDocs.filter((d) => d.group === group);
            if (list.length === 0) return null;
            return (
              <div key={group}>
                <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-500">
                  {groupLabels[group]}
                </div>
                <div className="space-y-0.5">
                  {list.map((doc) => {
                    const isActive = doc.id === activeDoc.id;
                    return (
                      <button
                        key={doc.id}
                        onClick={() => setActiveId(doc.id)}
                        className={`w-full px-2.5 py-2 rounded-md text-left text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-white text-[#1D4ED8] font-medium shadow-xs border border-slate-200'
                            : 'text-slate-700 hover:bg-slate-200/50 border border-transparent'
                        }`}
                      >
                        {doc.kind === 'json' ? (
                          <Code2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        )}
                        <span className="truncate">{t(doc.titleZh, doc.titleEn)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 px-6 lg:px-10 py-3 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono text-slate-500 truncate">{activeDoc.path}</span>
          </div>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t('下载原文件', 'Download File')}
          </button>
        </div>

        <article className="max-w-[900px] px-6 lg:px-10 py-8">
          {activeDoc.kind === 'json' ? (
            <pre className="p-5 bg-[#0F172A] text-slate-100 rounded-lg font-mono text-xs leading-relaxed overflow-x-auto border border-slate-800">
              {activeDoc.content}
            </pre>
          ) : (
            <SimpleMarkdown source={activeDoc.content} />
          )}
        </article>
      </main>
    </div>
  );
};

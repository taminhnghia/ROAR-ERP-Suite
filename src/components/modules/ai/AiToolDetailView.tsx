import React, { useState } from 'react';
import {
  Activity,
  Bookmark,
  Bot,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Paperclip,
  Save,
  Search,
  StickyNote,
  Trash2,
  Users,
} from 'lucide-react';
import { TOOL_ACTION_TYPES } from './aiDefaults';

export interface EditableToolItem {
  id: string;
  isBuiltin?: boolean;
  title: string;
  modelName: string;
  toolType: string;
  usageType: string;
  availableInMcp: boolean;
  readonlyTool: boolean;
  useInAi: boolean;
  codeSnippet: string;
  helpText: string;
  notes: string;
}

interface AiToolDetailViewProps {
  tool: EditableToolItem;
  index: number;
  total: number;
  userDisplayName: string;
  onBack: () => void;
  onNew: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSave: (updated: EditableToolItem) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export const AiToolDetailView: React.FC<AiToolDetailViewProps> = ({
  tool,
  index,
  total,
  userDisplayName,
  onBack,
  onNew,
  onPrev,
  onNext,
  onSave,
  onDelete,
}) => {
  const [form, setForm] = useState<EditableToolItem>(tool);
  const [innerTab, setInnerTab] = useState<'code' | 'help' | 'notes' | 'usage'>('code');
  const [bookmarked, setBookmarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [chatterMode, setChatterMode] = useState<'none' | 'message' | 'note'>('none');
  const [chatterDraft, setChatterDraft] = useState('');
  const [logs, setLogs] = useState<Array<{ author: string; time: string; text: string; kind: 'system' | 'note' | 'message' }>>([
    { author: 'ROAR Bot', time: '12:03 15 thg 12', text: 'Server Action được tạo', kind: 'system' },
  ]);

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  const handlePostChatter = () => {
    if (!chatterDraft.trim()) return;
    setLogs((prev) => [
      {
        author: userDisplayName || 'Người dùng',
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        text: chatterDraft.trim(),
        kind: chatterMode === 'note' ? 'note' : 'message',
      },
      ...prev,
    ]);
    setChatterDraft('');
    setChatterMode('none');
  };

  return (
    <div className="h-full flex flex-col bg-[#f8f9fa]">
      {/* Breadcrumb / Control Bar matching extra screenshot */}
      <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onNew}
            className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            Mới
          </button>
          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <button onClick={onBack} className="text-[#00A09D] hover:underline font-medium">
              Tools
            </button>
            <span className="text-slate-400">/</span>
            <span className="font-semibold text-slate-800 truncate">{form.title || 'Công cụ mới'}</span>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1 rounded bg-[#714B67] text-white text-xs font-medium hover:opacity-95 disabled:opacity-50 flex items-center gap-1"
          >
            <Save size={13} />
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
          {onDelete && !tool.isBuiltin && (
            <button
              onClick={onDelete}
              className="p-1.5 rounded text-rose-500 hover:bg-rose-50"
              title="Xóa công cụ"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setBookmarked((b) => !b)}
            className={`p-1.5 rounded border ${bookmarked ? 'border-amber-300 bg-amber-50 text-amber-600' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
            title="Đánh dấu"
          >
            <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
          <span className="text-xs text-slate-600 tabular-nums">
            {index + 1} / {total}
          </span>
          <div className="flex border border-slate-200 rounded overflow-hidden">
            <button
              onClick={onPrev}
              disabled={index <= 0}
              className="p-1.5 bg-white hover:bg-slate-50 disabled:opacity-35 border-r border-slate-200"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              onClick={onNext}
              disabled={index >= total - 1}
              className="p-1.5 bg-white hover:bg-slate-50 disabled:opacity-35"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split View: Left Form Sheet + Right Chatter */}
      <div className="flex-1 overflow-auto flex flex-col lg:flex-row">
        {/* Left Form Sheet */}
        <div className="flex-1 p-5 lg:p-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Tên công cụ AI..."
              className="w-full text-2xl font-semibold text-slate-900 border-b border-transparent focus:border-[#00A09D] pb-1 focus:outline-none"
            />

            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-4">
                <label className="w-28 text-xs font-semibold text-slate-600">Mô hình</label>
                <input
                  type="text"
                  value={form.modelName}
                  onChange={(e) => setForm((f) => ({ ...f, modelName: e.target.value }))}
                  className="flex-1 max-w-xs px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#00A09D]"
                />
              </div>

              <div className="flex items-start gap-4">
                <label className="w-28 text-xs font-semibold text-slate-600 pt-1.5">Loại</label>
                <div className="flex-1 flex flex-wrap gap-1.5">
                  {TOOL_ACTION_TYPES.map((typeName) => {
                    const active = form.toolType === typeName;
                    return (
                      <button
                        key={typeName}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, toolType: typeName }))}
                        className={`px-3 py-1 rounded text-xs border transition ${
                          active
                            ? 'bg-[#00A09D]/10 border-[#00A09D] text-[#007a78] font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {typeName}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Inner Notebook Tabs */}
            <div className="pt-2">
              <div className="flex items-center border-b border-slate-200 gap-1">
                {([
                  ['code', 'Mã'],
                  ['help', 'Hỗ trợ'],
                  ['notes', 'Notes'],
                  ['usage', 'Cách dùng'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setInnerTab(key)}
                    className={`px-4 py-2 text-xs font-medium border-b-2 transition -mb-px ${
                      innerTab === key
                        ? 'border-[#00A09D] text-slate-900 bg-white rounded-t-md'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="pt-4">
                {innerTab === 'code' && (
                  <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 flex">
                    <div className="w-10 py-3 bg-slate-100 border-r border-slate-200 text-right pr-2 text-xs font-mono text-slate-400 select-none">
                      {(form.codeSnippet || '').split('\n').map((_, i) => (
                        <div key={i} className="leading-6">
                          {i + 1}
                        </div>
                      ))}
                    </div>
                    <textarea
                      rows={Math.max(5, (form.codeSnippet || '').split('\n').length)}
                      value={form.codeSnippet}
                      onChange={(e) => setForm((f) => ({ ...f, codeSnippet: e.target.value }))}
                      className="flex-1 p-3 text-xs font-mono bg-white text-slate-800 leading-6 focus:outline-none"
                      spellCheck={false}
                    />
                  </div>
                )}

                {innerTab === 'help' && (
                  <textarea
                    rows={5}
                    value={form.helpText}
                    onChange={(e) => setForm((f) => ({ ...f, helpText: e.target.value }))}
                    placeholder="Hướng dẫn sử dụng công cụ AI này..."
                    className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                )}

                {innerTab === 'notes' && (
                  <textarea
                    rows={5}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Ghi chú nội bộ..."
                    className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                )}

                {innerTab === 'usage' && (
                  <div className="space-y-3 text-sm max-w-md">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Cách dùng</span>
                      <input
                        value={form.usageType}
                        onChange={(e) => setForm((f) => ({ ...f, usageType: e.target.value }))}
                        className="px-2.5 py-1 border border-slate-200 rounded text-xs"
                      />
                    </div>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-slate-600">Use in AI</span>
                      <input
                        type="checkbox"
                        checked={form.useInAi}
                        onChange={(e) => setForm((f) => ({ ...f, useInAi: e.target.checked }))}
                        className="accent-[#00A09D] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-slate-600">Available in MCP</span>
                      <input
                        type="checkbox"
                        checked={form.availableInMcp}
                        onChange={(e) => setForm((f) => ({ ...f, availableInMcp: e.target.checked }))}
                        className="accent-[#00A09D] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-slate-600">Readonly Tool</span>
                      <input
                        type="checkbox"
                        checked={form.readonlyTool}
                        onChange={(e) => setForm((f) => ({ ...f, readonlyTool: e.target.checked }))}
                        className="accent-[#00A09D] w-4 h-4"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Chatter Panel matching extra screenshot */}
        <div className="w-full lg:w-[340px] border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col shrink-0">
          <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setChatterMode('message')}
                className="px-2.5 py-1 rounded bg-[#714B67] text-white text-xs font-medium"
              >
                Gửi tin
              </button>
              <button
                onClick={() => setChatterMode('note')}
                className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                Ghi chú
              </button>
              <button className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50">
                WhatsApp
              </button>
              <button className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50">
                Hoạt động
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-slate-400">
              <Search size={14} />
              <Paperclip size={14} />
              <Users size={14} />
              <span className="text-[11px]">0</span>
            </div>
          </div>

          {chatterMode !== 'none' && (
            <div className="p-3 border-b border-slate-100 bg-slate-50 space-y-2">
              <textarea
                rows={3}
                value={chatterDraft}
                onChange={(e) => setChatterDraft(e.target.value)}
                placeholder={chatterMode === 'note' ? 'Ghi chú nội bộ...' : 'Gửi tin nhắn...'}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#00A09D]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  onClick={() => setChatterMode('none')}
                  className="px-2.5 py-1 rounded text-xs text-slate-600 hover:bg-slate-200"
                >
                  Hủy
                </button>
                <button
                  onClick={handlePostChatter}
                  className="px-3 py-1 rounded bg-[#714B67] text-white text-xs font-medium"
                >
                  Gửi
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 p-4 space-y-4 overflow-auto">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <div className="flex-1 h-px bg-slate-200" />
              <span>15 thg 12, 2026</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {logs.map((l, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    l.kind === 'system'
                      ? 'bg-teal-100 text-teal-700'
                      : l.kind === 'note'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-fuchsia-100 text-[#714B67]'
                  }`}
                >
                  {l.kind === 'system' ? (
                    <Bot size={15} />
                  ) : l.kind === 'note' ? (
                    <StickyNote size={14} />
                  ) : (
                    <MessageSquare size={14} />
                  )}
                </div>
                <div className="min-w-0 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">{l.author}</span>
                    <span className="text-[10px] text-slate-400">{l.time}</span>
                  </div>
                  <div className="text-slate-600 mt-0.5">{l.text}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-2.5 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1">
            <Activity size={12} />
            Nhật ký thay đổi công cụ
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  MessageSquareText,
  MoreVertical,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { AiRecord, AiRecordType, RoleDefinition } from '../../types/erp';
import { sanitizeId } from '../../utils/format';
import { AiChatDrawer } from './ai/AiChatDrawer';
import {
  BUILTIN_AI_AGENTS,
  BUILTIN_AI_PROMPTS,
  BUILTIN_AI_SKILLS,
  BUILTIN_AI_TOOLS,
  filterAiRecordsByType,
} from './ai/aiDefaults';
import { AiToolDetailView, EditableToolItem } from './ai/AiToolDetailView';

interface AiModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  role: RoleDefinition;
  aiRecords: AiRecord[];
}

const AiLogoBadge: React.FC<{ variant?: 'ai' | 'livechat'; size?: 'sm' | 'md' }> = ({
  variant = 'ai',
  size = 'md',
}) => {
  if (variant === 'livechat') {
    return (
      <div
        className={`${
          size === 'sm' ? 'w-5 h-5' : 'w-12 h-12'
        } rounded-xl bg-gradient-to-br from-rose-200 to-rose-400 text-rose-800 flex items-center justify-center shrink-0`}
      >
        <UserRound size={size === 'sm' ? 12 : 26} />
      </div>
    );
  }
  return (
    <div
      className={`${
        size === 'sm' ? 'w-5 h-5 text-[10px]' : 'w-12 h-12 text-xl'
      } rounded-xl bg-gradient-to-br from-amber-50 via-purple-50 to-fuchsia-100 border border-purple-100 flex items-center justify-center font-black tracking-tighter shrink-0`}
    >
      <span className="bg-gradient-to-br from-[#714B67] via-rose-500 to-amber-500 bg-clip-text text-transparent">
        AI
      </span>
    </div>
  );
};

export const AiModule: React.FC<AiModuleProps> = ({
  activeTab,
  uid,
  userDisplayName,
  isAdmin,
  aiRecords,
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>(
    activeTab === 'agents' ? 'kanban' : 'list'
  );
  const [useInAiFilter, setUseInAiFilter] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Active detail / chat state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [chatTarget, setChatTarget] = useState<{
    title: string;
    subtitle: string;
    systemPrompt: string;
    initialUserPrompt?: string;
    skills?: string[];
  } | null>(null);
  const [activeToolIdx, setActiveToolIdx] = useState<number | null>(null);

  // Create Modal
  const [createType, setCreateType] = useState<AiRecordType | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formModel, setFormModel] = useState('AI Tool');
  const [formAgent, setFormAgent] = useState('ROAR AI');
  const [formTask, setFormTask] = useState('');
  const [formSystemPrompt, setFormSystemPrompt] = useState('');
  const [formSkillsText, setFormSkillsText] = useState('');

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 4000);
  };

  // Merge built-in catalog + custom Firestore records
  const mergedAgents = useMemo(() => {
    const custom = filterAiRecordsByType(aiRecords, 'agent').map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      avatarKey: (r.avatarKey === 'livechat' ? 'livechat' : 'ai') as 'ai' | 'livechat',
      skills: r.skills,
      systemPrompt: r.systemPrompt || r.description,
      ownerId: r.ownerId,
      isBuiltin: false,
    }));
    const builtin = BUILTIN_AI_AGENTS.map((a) => ({ ...a, ownerId: 'system' }));
    return [...custom, ...builtin];
  }, [aiRecords]);

  const mergedSkills = useMemo(() => {
    const custom = filterAiRecordsByType(aiRecords, 'skill').map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      ownerId: r.ownerId,
      isBuiltin: false,
    }));
    return [...custom, ...BUILTIN_AI_SKILLS.map((s) => ({ ...s, ownerId: 'system' }))];
  }, [aiRecords]);

  const mergedTools = useMemo<EditableToolItem[]>(() => {
    const custom = filterAiRecordsByType(aiRecords, 'tool').map((r) => ({
      id: r.id,
      title: r.title,
      modelName: r.modelName || 'AI Tool',
      toolType: r.toolType || 'Thực thi mã',
      usageType: r.usageType || 'Tác vụ phía máy chủ',
      availableInMcp: r.availableInMcp,
      readonlyTool: r.readonlyTool,
      useInAi: r.useInAi,
      codeSnippet: r.systemPrompt || '',
      helpText: r.description || '',
      notes: r.taskLabel || '',
      isBuiltin: false,
    }));
    return [...custom, ...BUILTIN_AI_TOOLS];
  }, [aiRecords]);

  const mergedPrompts = useMemo(() => {
    const custom = filterAiRecordsByType(aiRecords, 'prompt').map((r) => ({
      id: r.id,
      title: r.title,
      taskLabel: r.taskLabel || r.description,
      agentName: r.agentName || 'ROAR AI',
      systemPrompt: r.systemPrompt || r.description,
      ownerId: r.ownerId,
      isBuiltin: false,
    }));
    return [...custom, ...BUILTIN_AI_PROMPTS.map((p) => ({ ...p, ownerId: 'system' }))];
  }, [aiRecords]);

  const q = search.trim().toLowerCase();

  const filteredAgents = useMemo(
    () =>
      mergedAgents.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.skills.some((s) => s.toLowerCase().includes(q))
      ),
    [mergedAgents, q]
  );

  const filteredSkills = useMemo(
    () =>
      mergedSkills.filter(
        (s) => !q || s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
      ),
    [mergedSkills, q]
  );

  const filteredTools = useMemo(
    () =>
      mergedTools.filter((t) => {
        if (useInAiFilter && !t.useInAi) return false;
        if (q && !t.title.toLowerCase().includes(q) && !t.modelName.toLowerCase().includes(q)) return false;
        return true;
      }),
    [mergedTools, useInAiFilter, q]
  );

  const filteredPrompts = useMemo(
    () =>
      mergedPrompts.filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.taskLabel.toLowerCase().includes(q) ||
          p.agentName.toLowerCase().includes(q)
      ),
    [mergedPrompts, q]
  );

  const openCreateModal = (type: AiRecordType) => {
    setFormTitle('');
    setFormDesc('');
    setFormModel('AI Tool');
    setFormAgent('ROAR AI');
    setFormTask('');
    setFormSystemPrompt('');
    setFormSkillsText('');
    setCreateType(type);
  };

  const handleSaveNewRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createType || !formTitle.trim()) return;
    setBusy(true);
    try {
      const skillsArr = formSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);

      await setDoc(doc(db, 'aiRecords', sanitizeId('ai')), {
        recordType: createType,
        title: formTitle.trim().slice(0, 140),
        description: formDesc.trim().slice(0, 1000),
        avatarKey: 'ai',
        modelName: (formModel || 'AI Tool').slice(0, 80),
        toolType: createType === 'tool' ? 'Thực thi mã' : '',
        usageType: createType === 'tool' ? 'Tác vụ phía máy chủ' : '',
        availableInMcp: false,
        readonlyTool: false,
        useInAi: true,
        agentName: (formAgent || 'ROAR AI').slice(0, 120),
        taskLabel: formTask.trim().slice(0, 200),
        systemPrompt: (formSystemPrompt || formDesc).trim().slice(0, 2000),
        skills: skillsArr,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreateType(null);
      showToast(`Đã tạo mới "${formTitle.trim()}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'aiRecords');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToolDetail = async (updated: EditableToolItem) => {
    try {
      if (updated.isBuiltin) {
        await setDoc(doc(db, 'aiRecords', sanitizeId('ai')), {
          recordType: 'tool',
          title: updated.title.trim().slice(0, 140),
          description: updated.helpText.slice(0, 1000),
          avatarKey: 'ai',
          modelName: updated.modelName.slice(0, 80),
          toolType: updated.toolType.slice(0, 80),
          usageType: updated.usageType.slice(0, 80),
          availableInMcp: updated.availableInMcp,
          readonlyTool: updated.readonlyTool,
          useInAi: updated.useInAi,
          agentName: 'ROAR AI',
          taskLabel: updated.notes.slice(0, 200),
          systemPrompt: updated.codeSnippet.slice(0, 2000),
          skills: [],
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã lưu bản sao tùy chỉnh "${updated.title}".`);
      } else {
        await updateDoc(doc(db, 'aiRecords', updated.id), {
          title: updated.title.trim().slice(0, 140),
          description: updated.helpText.slice(0, 1000),
          modelName: updated.modelName.slice(0, 80),
          toolType: updated.toolType.slice(0, 80),
          usageType: updated.usageType.slice(0, 80),
          availableInMcp: updated.availableInMcp,
          readonlyTool: updated.readonlyTool,
          useInAi: updated.useInAi,
          taskLabel: updated.notes.slice(0, 200),
          systemPrompt: updated.codeSnippet.slice(0, 2000),
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã cập nhật công cụ "${updated.title}".`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `aiRecords/${updated.id}`);
    }
  };

  const handleDeleteRecord = async (id: string, title: string) => {
    try {
      await deleteDoc(doc(db, 'aiRecords', id));
      showToast(`Đã xóa "${title}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `aiRecords/${id}`);
    }
  };

  // --- Tool Detail Form View (Extra Screenshot) ---
  if (activeTab === 'tools' && activeToolIdx !== null && filteredTools[activeToolIdx]) {
    const tool = filteredTools[activeToolIdx];
    return (
      <AiToolDetailView
        key={tool.id}
        tool={tool}
        index={activeToolIdx}
        total={filteredTools.length}
        userDisplayName={userDisplayName}
        onBack={() => setActiveToolIdx(null)}
        onNew={() => {
          setActiveToolIdx(null);
          openCreateModal('tool');
        }}
        onPrev={() => setActiveToolIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() =>
          setActiveToolIdx((i) => (i !== null && i < filteredTools.length - 1 ? i + 1 : i))
        }
        onSave={handleSaveToolDetail}
        onDelete={
          !tool.isBuiltin
            ? async () => {
                await handleDeleteRecord(tool.id, tool.title);
                setActiveToolIdx(null);
              }
            : undefined
        }
      />
    );
  }

  const renderControlBar = (
    title: string,
    totalCount: number,
    onNew: () => void,
    options?: { chip?: React.ReactNode; showViews?: boolean }
  ) => (
    <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <button
          onClick={onNew}
          className="px-3.5 py-1.5 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95 flex items-center gap-1"
        >
          <Plus size={15} />
          Mới
        </button>
        <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      </div>

      <div className="flex-1 max-w-md flex items-center gap-2 border border-slate-300 rounded-full px-3.5 py-1.5 bg-white focus-within:border-[#00A09D]">
        <Search size={14} className="text-slate-400 shrink-0" />
        {options?.chip}
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm kiếm..."
          className="flex-1 text-sm focus:outline-none min-w-[80px]"
        />
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-500 tabular-nums">
          {totalCount > 0 ? `1-${totalCount} / ${totalCount}` : '0 / 0'}
        </span>
        <div className="flex border border-slate-200 rounded-lg overflow-hidden">
          <button className="p-1.5 bg-slate-50 text-slate-400 border-r border-slate-200">
            <ChevronLeft size={14} />
          </button>
          <button className="p-1.5 bg-slate-50 text-slate-400">
            <ChevronRight size={14} />
          </button>
        </div>
        {options?.showViews !== false && (
          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded ${viewMode === 'kanban' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
              title="Kanban"
            >
              <Columns3 size={15} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
              title="Danh sách"
            >
              <List size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-[#f8f9fa]">
      {feedback && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-emerald-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== TƯ VẤN VIÊN / AGENTS (Screenshot 1) ==================== */}
      {(activeTab === 'agents' || !['skills', 'tools', 'prompts'].includes(activeTab)) && (
        <>
          {renderControlBar('Tư vấn viên', filteredAgents.length, () => openCreateModal('agent'))}
          <div className="p-5 flex-1 overflow-auto">
            {viewMode === 'list' ? (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">Tư vấn viên</th>
                      <th className="py-3 px-4 text-left">Mô tả</th>
                      <th className="py-3 px-4 text-left">Kỹ năng</th>
                      <th className="py-3 px-4 text-right">Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAgents.map((a) => (
                      <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 font-semibold text-slate-800">
                            <AiLogoBadge variant={a.avatarKey} size="sm" />
                            {a.title}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-md">{a.description}</td>
                        <td className="py-3 px-4 text-xs text-slate-500">{a.skills.length} skills</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() =>
                              setChatTarget({
                                title: a.title,
                                subtitle: a.description,
                                systemPrompt: a.systemPrompt,
                                skills: a.skills,
                              })
                            }
                            className="px-3 py-1 rounded-lg bg-[#00A09D] text-white text-xs font-medium hover:opacity-95"
                          >
                            Trò chuyện
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredAgents.map((a) => {
                  const shown = a.skills.slice(0, 7);
                  const extra = a.skills.length - shown.length;
                  return (
                    <div
                      key={a.id}
                      onClick={() =>
                        setChatTarget({
                          title: a.title,
                          subtitle: a.description,
                          systemPrompt: a.systemPrompt,
                          skills: a.skills,
                        })
                      }
                      className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:border-[#00A09D] hover:shadow-md transition cursor-pointer relative flex flex-col justify-between min-h-[170px]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <AiLogoBadge variant={a.avatarKey} />
                            <div className="text-base font-bold text-slate-900 truncate">{a.title}</div>
                          </div>
                          <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => setOpenMenuId((cur) => (cur === a.id ? null : a.id))}
                              className="p-1 rounded hover:bg-slate-100 text-slate-400"
                            >
                              <MoreVertical size={16} />
                            </button>
                            {openMenuId === a.id && (
                              <div className="absolute right-0 mt-1 w-40 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20 text-xs">
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setChatTarget({
                                      title: a.title,
                                      subtitle: a.description,
                                      systemPrompt: a.systemPrompt,
                                      skills: a.skills,
                                    });
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-1.5 text-slate-700"
                                >
                                  <MessageSquareText size={13} /> Trò chuyện thử
                                </button>
                                {!a.isBuiltin && (isAdmin || a.ownerId === uid) && (
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      handleDeleteRecord(a.id, a.title);
                                    }}
                                    className="w-full px-3 py-1.5 text-left hover:bg-rose-50 flex items-center gap-1.5 text-rose-600"
                                  >
                                    <Trash2 size={13} /> Xóa
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 mt-3 leading-relaxed">{a.description}</p>
                      </div>

                      <div className="flex flex-wrap gap-1 mt-3">
                        {shown.map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            {sk}
                          </span>
                        ))}
                        {extra > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-600 border border-slate-200 font-medium">
                            +{extra}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== SKILLS (Screenshots 3, 4, 5) ==================== */}
      {activeTab === 'skills' && (
        <>
          {renderControlBar('Skills', filteredSkills.length, () => openCreateModal('skill'))}
          <div className="p-5 flex-1 overflow-auto">
            {viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSkills.map((s) => (
                  <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-sm font-bold text-slate-800">{s.title}</div>
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{s.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left w-64">Title</th>
                      <th className="py-3 px-4 text-left">Mô tả</th>
                      <th className="py-3 px-4 w-12" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSkills.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-800 align-top">{s.title}</td>
                        <td className="py-3 px-4 text-slate-600 text-xs leading-relaxed whitespace-pre-line">
                          {s.description}
                        </td>
                        <td className="py-3 px-4 text-right align-top">
                          {!s.isBuiltin && (isAdmin || s.ownerId === uid) && (
                            <button
                              onClick={() => handleDeleteRecord(s.id, s.title)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== TOOLS (Screenshots 6, 7, 8 + Extra Detail View) ==================== */}
      {activeTab === 'tools' && (
        <>
          {renderControlBar('Tools', filteredTools.length, () => openCreateModal('tool'), {
            showViews: false,
            chip: (
              <button
                onClick={() => setUseInAiFilter((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${
                  useInAiFilter
                    ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67] font-medium'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
              >
                Use in AI is set {useInAiFilter && <X size={11} />}
              </button>
            ),
          })}
          <div className="p-5 flex-1 overflow-auto">
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-sm min-w-[820px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4 text-left">Tên</th>
                    <th className="py-3 px-4 text-left">Mô hình</th>
                    <th className="py-3 px-4 text-left">Loại</th>
                    <th className="py-3 px-4 text-left">Cách dùng</th>
                    <th className="py-3 px-4 text-center">Available in MCP</th>
                    <th className="py-3 px-4 text-center">Readonly Tool</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTools.map((t, idx) => (
                    <tr
                      key={t.id}
                      onClick={() => setActiveToolIdx(idx)}
                      className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-800">{t.title}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.modelName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.toolType}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.usageType}</td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="checkbox"
                          readOnly
                          checked={t.availableInMcp}
                          className="accent-[#00A09D] w-4 h-4 pointer-events-none"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="checkbox"
                          readOnly
                          checked={t.readonlyTool}
                          className="accent-[#00A09D] w-4 h-4 pointer-events-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ==================== DEFAULT PROMPTS (Screenshots 9, 10) ==================== */}
      {activeTab === 'prompts' && (
        <>
          {renderControlBar('Default Prompts', filteredPrompts.length, () => openCreateModal('prompt'))}
          <div className="p-5 flex-1 overflow-auto">
            {viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredPrompts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() =>
                      setChatTarget({
                        title: p.title,
                        subtitle: `${p.agentName} • ${p.taskLabel}`,
                        systemPrompt: p.systemPrompt,
                      })
                    }
                    className="bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-[#00A09D] shadow-xs transition"
                  >
                    <div className="text-sm font-bold text-slate-800">{p.title}</div>
                    <div className="text-xs text-slate-500 mt-1">{p.taskLabel}</div>
                    <div className="flex items-center gap-1.5 mt-3 text-xs font-medium text-slate-700">
                      <AiLogoBadge size="sm" />
                      {p.agentName}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">Tên</th>
                      <th className="py-3 px-4 text-left">Tác vụ</th>
                      <th className="py-3 px-4 text-left">Tác nhân</th>
                      <th className="py-3 px-4 text-right w-28" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPrompts.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() =>
                          setChatTarget({
                            title: p.title,
                            subtitle: `${p.agentName} • ${p.taskLabel}`,
                            systemPrompt: p.systemPrompt,
                          })
                        }
                        className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 px-4 font-medium text-slate-800">{p.title}</td>
                        <td className="py-2.5 px-4 text-slate-600">{p.taskLabel}</td>
                        <td className="py-2.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-slate-700">
                            <AiLogoBadge size="sm" />
                            {p.agentName}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#00A09D]">
                            <Sparkles size={12} /> Chạy thử
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== CREATE RECORD MODAL ==================== */}
      {createType && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewRecord}
            className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                Thêm mới{' '}
                {createType === 'agent'
                  ? 'Tư vấn viên AI'
                  : createType === 'skill'
                  ? 'Skill'
                  : createType === 'tool'
                  ? 'Tool'
                  : 'Default Prompt'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateType(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tên *</label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                />
              </div>
              {createType === 'tool' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Mô hình</label>
                  <input
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              {createType === 'prompt' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tác vụ</label>
                    <input
                      value={formTask}
                      onChange={(e) => setFormTask(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tác nhân</label>
                    <input
                      value={formAgent}
                      onChange={(e) => setFormAgent(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              {createType === 'agent' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Skills (cách nhau bởi dấu phẩy)
                  </label>
                  <input
                    value={formSkillsText}
                    onChange={(e) => setFormSkillsText(e.target.value)}
                    placeholder="Search Database, Update Records"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              {(createType === 'agent' || createType === 'prompt' || createType === 'tool') && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {createType === 'tool' ? 'Mã nguồn (Code snippet)' : 'System Prompt'}
                  </label>
                  <textarea
                    rows={3}
                    value={formSystemPrompt}
                    onChange={(e) => setFormSystemPrompt(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateType(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== LIVE AI CHAT DRAWER ==================== */}
      {chatTarget && (
        <AiChatDrawer
          title={chatTarget.title}
          subtitle={chatTarget.subtitle}
          systemPrompt={chatTarget.systemPrompt}
          initialUserPrompt={chatTarget.initialUserPrompt}
          skills={chatTarget.skills}
          onClose={() => setChatTarget(null)}
        />
      )}
    </div>
  );
};

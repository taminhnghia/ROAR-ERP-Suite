import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Copy, Check, RotateCcw, Send, Sparkles, X } from 'lucide-react';

interface ChatMsg {
  role: 'user' | 'model';
  text: string;
}

interface AiChatDrawerProps {
  title: string;
  subtitle: string;
  systemPrompt: string;
  initialUserPrompt?: string;
  skills?: string[];
  onClose: () => void;
}

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({
  title,
  subtitle,
  systemPrompt,
  initialUserPrompt = '',
  skills = [],
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState(initialUserPrompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    setError(null);
    const nextHistory = [...messages, { role: 'user' as const, text }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    try {
      const fullSystem =
        skills.length > 0
          ? `${systemPrompt}\nKỹ năng được trang bị: ${skills.join(', ')}.`
          : systemPrompt;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          systemInstruction: fullSystem,
          history: messages,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setMessages((prev) => [...prev, { role: 'model', text: data.reply || 'Không có nội dung phản hồi.' }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn tới AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/35 flex justify-end">
      <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#714B67] to-[#8a5d7d] text-white flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{title}</div>
              <div className="text-[11px] text-white/80 truncate">{subtitle}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="p-1.5 rounded-lg hover:bg-white/15"
              title="Làm mới hội thoại"
            >
              <RotateCcw size={15} />
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-auto p-4 space-y-3 bg-slate-50">
          {messages.length === 0 && (
            <div className="text-center py-8 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mx-auto">
                <Sparkles size={22} />
              </div>
              <div className="text-sm font-semibold text-slate-800">Bắt đầu trò chuyện với {title}</div>
              <div className="text-xs text-slate-500 max-w-xs mx-auto">
                Trợ lý chạy trực tiếp trên máy chủ AI của ROAR ERP. Hãy đặt câu hỏi hoặc chọn gợi ý bên dưới.
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                {[
                  'Tóm tắt quy trình chốt đơn cuối tháng',
                  'Soạn email nhắc khách thanh toán lịch sự',
                  'Gợi ý 3 KPI cho đội ngũ bán hàng',
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs text-slate-700 hover:border-[#00A09D] hover:text-[#007a78] transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed shadow-xs ${
                  m.role === 'user'
                    ? 'bg-[#714B67] text-white rounded-br-sm'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                }`}
              >
                {m.text}
                {m.role === 'model' && (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(m.text);
                        setCopiedIdx(idx);
                        setTimeout(() => setCopiedIdx(null), 1500);
                      }}
                      className="text-[11px] text-slate-400 hover:text-slate-700 inline-flex items-center gap-1"
                    >
                      {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                      {copiedIdx === idx ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-2.5 text-xs text-slate-500">
                Đang suy nghĩ...
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 bg-white border-t border-slate-200 flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Nhập câu hỏi hoặc yêu cầu..."
            className="flex-1 resize-none px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#00A09D]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-3 rounded-xl bg-[#00A09D] text-white hover:opacity-95 disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};

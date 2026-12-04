import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User, Loader2, HelpCircle } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface GeminiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  institutionName: string;
}

const QUICK_PROMPTS = [
  'Apa saja berkas persyaratan pendaftaran PSB?',
  'Kapan jadwal ujian dan pengumuman kelulusan?',
  'Apa perbedaan warna background pas foto?',
  'Bagaimana cara cek status pendaftaran saya?'
];

export const GeminiAssistantDrawer: React.FC<GeminiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  institutionName
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Assalamu'alaikum Warahmatullahi Wabarakatuh. Selamat datang di layanan Asisten Cerdas PSB ${institutionName} Tahun Ajaran 2027–2028. Ada yang dapat saya bantu terkait persyaratan berkas, jadwal ujian, atau alur pendaftaran?`,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.map((m) => ({ role: m.role, text: m.text }))
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Terjadi kendala saat menghubungi Asisten AI.');
      }

      const aiMessage: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, aiMessage]);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memuat respons dari server Gemini.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#0B4F32]/20">
        {/* Header */}
        <div className="bg-islamic-pattern px-5 py-4 text-white border-b-2 border-[#C59B27] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C59B27] text-[#06301E] flex items-center justify-center font-bold shadow-sm">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Asisten Cerdas PSB</h3>
              <p className="text-xs text-[#E5C158]">Dukungan Gemini AI · {institutionName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Tutup Asisten"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Prompts */}
        <div className="px-4 py-2.5 bg-[#F6F5F0] border-b border-stone-200">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B4F32] mb-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>Pertanyaan Populer Wali Santri:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                disabled={isLoading}
                className="text-left text-xs px-2.5 py-1 rounded-md bg-white border border-stone-200 text-stone-700 hover:border-[#0B4F32] hover:text-[#0B4F32] transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50/60">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-[#0B4F32] text-[#E5C158] flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0B4F32] text-white'
                    : 'bg-white text-stone-800 border border-stone-200 shadow-2xs'
                }`}
              >
                <div className="whitespace-pre-line">{msg.text}</div>
                <div
                  className={`text-[10px] mt-1 text-right ${
                    msg.role === 'user' ? 'text-emerald-200' : 'text-stone-400'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>
              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-[#C59B27]/20 text-[#0B4F32] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-stone-500 px-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0B4F32]" />
              <span>Asisten PSB sedang menyusun jawaban...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="p-3 bg-white border-t border-stone-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan seputar PSB Trubus Iman..."
            className="flex-1 text-sm px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="px-4 py-2.5 rounded-lg bg-[#0B4F32] text-white font-semibold text-sm hover:bg-[#083b25] disabled:opacity-50 transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
};

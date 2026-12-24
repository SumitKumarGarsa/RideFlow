import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Send, ShieldCheck } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';
import { CHAT_QUICK_REPLIES } from '../../data/mockData';

export default function ChatDrawer({ onClose }) {
  const { activeRide, chatMessages, sendChatMessage } = useRiderStore();
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendChatMessage(input);
    setInput('');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[850] bg-black/35 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 28, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm h-[70vh] sm:h-[520px] rounded-t-3xl sm:rounded-2xl rf-panel shadow-sheet flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b rf-divider flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center font-bold text-[12px]">
              {activeRide?.captain?.initials}
            </div>
            <div>
              <div className="text-[13.5px] font-bold text-[var(--ink)] flex items-center gap-1">
                {activeRide?.captain?.name}
                <ShieldCheck className="w-3.5 h-3.5 text-transit" />
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] font-mono">
                {activeRide?.vehicle?.plate}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close chat drawer"
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-stone)] flex items-center justify-center text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {chatMessages.map((msg) => {
            const isRider = msg.sender === 'rider';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isRider ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-[13px] leading-snug ${
                    isRider
                      ? 'bg-[var(--ink)] text-[var(--bg)] rounded-br-sm'
                      : 'bg-[var(--bg-stone)] text-[var(--ink)] border rf-divider rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-[var(--ink-muted)] mt-1 px-1">
                  {msg.time}
                </span>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Quick Reply Chips */}
        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {CHAT_QUICK_REPLIES.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendChatMessage(chip)}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full rf-btn-secondary"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="p-3 border-t rf-divider flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message your captain…"
            className="rf-input flex-1 px-3.5 py-2.5 rounded-xl text-[13px]"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="w-10 h-10 rounded-xl rf-btn-primary flex items-center justify-center shrink-0"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
}

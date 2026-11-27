import React, { useEffect, useState } from 'react';
import { Bell, Bot, Check, MessageSquare, Send, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ChatMessage } from '../types/marketplace';

interface SupportNotificationsDrawerProps {
  open: boolean;
  initialTab: 'chat' | 'ai' | 'alerts';
  targetSeller?: { vendorId: string; vendorName: string; productTitle: string } | null;
  onClose: () => void;
}

export function SupportNotificationsDrawer({
  open,
  initialTab,
  targetSeller,
  onClose,
}: SupportNotificationsDrawerProps) {
  const {
    user,
    language,
    products,
    notifications,
    conversations,
    openOrCreateConversation,
    sendChatMessage,
    subscribeConversationMessages,
    markNotificationRead,
    loginWithGoogle,
    socketConnected,
  } = useMarketplace();

  const [tab, setTab] = useState<'chat' | 'ai' | 'alerts'>(initialTab);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');

  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  // Open seller or support conversation when drawer opens on chat tab
  useEffect(() => {
    if (!open || !user || tab !== 'chat') return;
    let active = true;
    const initConv = async () => {
      const channel = targetSeller ? 'seller' : 'support';
      const sellerId = targetSeller ? targetSeller.vendorId : 'support_desk';
      const subject = targetSeller ? `Inquiry: ${targetSeller.productTitle}` : 'Customer Support Desk';
      const convId = await openOrCreateConversation(channel, sellerId, subject);
      if (active) setActiveConvId(convId);
    };
    initConv().catch(() => {});
    return () => {
      active = false;
    };
  }, [open, user, tab, targetSeller, openOrCreateConversation]);

  useEffect(() => {
    if (!activeConvId) return;
    const unsub = subscribeConversationMessages(activeConvId, setMessages);
    return () => unsub();
  }, [activeConvId, subscribeConversationMessages]);

  if (!open) return null;

  const handleSendLiveMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !chatInput.trim()) return;
    const text = chatInput;
    setChatInput('');
    await sendChatMessage(activeConvId, text, 'customer');
  };

  const handleSendAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInput.trim() || aiLoading) return;
    const prompt = aiInput.trim();
    setAiInput('');
    setAiMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, language, catalog: products }),
      });
      const data = await res.json();
      setAiMessages((prev) => [
        ...prev,
        { role: 'ai', text: data.success ? data.reply : data.error || 'Support service unavailable.' },
      ]);
    } catch {
      setAiMessages((prev) => [...prev, { role: 'ai', text: 'Unable to reach AI support endpoint.' }]);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-stone-200 shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#141413]">Support & Live Alerts</h2>
            <p className="text-[11px] text-stone-500">
              {socketConnected ? 'Real-time Socket.IO & Firestore connected' : 'Connecting real-time channel...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 py-2.5 border-b border-stone-200 bg-[#F8F8F6] grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'chat' ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Live Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'ai' ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer tabular-nums ${
              tab === 'alerts' ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Alerts ({notifications.filter((n) => !n.read).length})</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col">
          {tab === 'chat' && (
            <>
              {!user ? (
                <div className="my-auto text-center space-y-4 p-6 border border-stone-200 rounded-xl bg-[#F8F8F6]">
                  <p className="text-sm font-medium text-[#141413]">Sign in to message support or vendors live.</p>
                  <button
                    type="button"
                    onClick={loginWithGoogle}
                    className="px-4 py-2.5 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    {conversations.length > 1 && (
                      <select
                        value={activeConvId || ''}
                        onChange={(e) => setActiveConvId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-stone-50"
                      >
                        {conversations.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.subject} ({c.channel})
                          </option>
                        ))}
                      </select>
                    )}
                    {messages.length === 0 ? (
                      <p className="text-xs text-stone-500 text-center py-8">
                        Start a live conversation with {targetSeller ? targetSeller.vendorName : 'Meridian Support'}.
                      </p>
                    ) : (
                      messages.map((m) => {
                        const mine = m.senderId === user.uid;
                        return (
                          <div
                            key={m.id}
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                              mine
                                ? 'ml-auto bg-[#141413] text-white'
                                : 'mr-auto bg-stone-100 text-[#141413] border border-stone-200'
                            }`}
                          >
                            <div className="text-[10px] opacity-70 mb-0.5">
                              {m.senderName} · {m.senderRole}
                            </div>
                            <div>{m.body}</div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleSendLiveMessage} className="flex gap-2 pt-3 border-t border-stone-200">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Write a message..."
                      className="flex-1 px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-lg bg-[#141413] text-white cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </>
          )}

          {tab === 'ai' && (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                {aiMessages.length === 0 && (
                  <div className="p-4 rounded-xl bg-[#F8F8F6] border border-stone-200 text-xs text-stone-600 space-y-2">
                    <p className="font-semibold text-[#141413]">Meridian AI Concierge</p>
                    <p>Ask about product specs, Cash on Delivery limits, tax rates, or warehouse dispatch times.</p>
                  </div>
                )}
                {aiMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'ml-auto bg-[#141413] text-white'
                        : 'mr-auto bg-stone-100 text-[#141413] border border-stone-200'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
                {aiLoading && <p className="text-xs text-stone-500">Thinking...</p>}
              </div>

              <form onSubmit={handleSendAi} className="flex gap-2 pt-3 border-t border-stone-200">
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Ask AI about products, shipping, or COD..."
                  className="flex-1 px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="px-4 py-2.5 rounded-lg bg-[#141413] text-white disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {tab === 'alerts' && (
            <div className="space-y-3">
              {notifications.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-500">
                  No notifications yet. Order updates and restock alerts appear here in real time.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-xl border ${
                      n.read ? 'bg-white border-stone-200' : 'bg-[#F8F8F6] border-[#141413]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs uppercase tracking-wider text-stone-500">{n.type}</div>
                        <div className="text-sm font-semibold text-[#141413] mt-0.5">{n.title}</div>
                        <p className="text-xs text-stone-600 mt-1">{n.message}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          aria-label="Mark as read"
                          className="p-1.5 rounded-md hover:bg-stone-200 text-stone-600 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Mail, MailOpen, Trash2 } from 'lucide-react';
import {
  deleteMessageRecord,
  listOwnerMessages,
  updateMessageStatus,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { ContactMessage } from '../../types';

export function MessagesView({ onChanged }: { onChanged?: () => void }) {
  const { user } = useAuth();
  const { notify, confirm } = useToast();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listOwnerMessages(user.uid);
      setMessages(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load inbox.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleStatus = async (msg: ContactMessage) => {
    const nextStatus = msg.status === 'unread' ? 'read' : 'unread';
    try {
      await updateMessageStatus(msg.messageId, nextStatus);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === msg.messageId ? { ...m, status: nextStatus } : m
        )
      );
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (msg: ContactMessage) => {
    const ok = await confirm({
      title: 'Delete Message',
      description: `Delete message from ${msg.senderName}? This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteMessageRecord(msg.messageId);
      setMessages((prev) =>
        prev.filter((m) => m.messageId !== msg.messageId)
      );
      onChanged?.();
      notify('Message deleted', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'createdAt',
      'portfolioTitle',
      'status',
      'senderName',
      'senderEmail',
      'subject',
      'message',
    ];
    const escapeCell = (val: string) =>
      `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = messages.map((m) => [
      m.createdAt,
      m.portfolioTitle,
      m.status,
      m.senderName,
      m.senderEmail,
      m.subject,
      m.message,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'portfolioai-messages.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const visible =
    filter === 'unread'
      ? messages.filter((m) => m.status === 'unread')
      : messages;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Contact Messages
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inquiries submitted from recruiters and visitors through your
            published portfolios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          )}
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              All ({messages.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                filter === 'unread'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Unread ({messages.filter((m) => m.status === 'unread').length})
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Mail className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No messages received yet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            When visitors submit the contact form on a published portfolio, their
            inquiries appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((m) => (
            <div
              key={m.messageId}
              className={`rounded-2xl border bg-white p-5 ${
                m.status === 'unread'
                  ? 'border-indigo-300'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span
                      className={
                        m.status === 'unread'
                          ? 'font-semibold text-indigo-700'
                          : 'text-slate-500'
                      }
                    >
                      {m.status === 'unread' ? 'Unread' : 'Read'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{m.portfolioTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">
                    {m.subject || 'Portfolio Inquiry'}
                  </h3>
                  <p className="text-xs text-slate-600">
                    From {m.senderName} ({m.senderEmail})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleStatus(m)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {m.status === 'unread' ? (
                      <>
                        <MailOpen className="h-3.5 w-3.5" /> Mark Read
                      </>
                    ) : (
                      <>
                        <Mail className="h-3.5 w-3.5" /> Mark Unread
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {m.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

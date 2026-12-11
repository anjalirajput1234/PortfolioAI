import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { submitPublicContactMessage } from '../../services/firestoreRepository';
import {
  ModernProfessionalTemplate,
  type RenderablePortfolio,
} from './ModernProfessionalTemplate';
import { CreativePortfolioTemplate } from './CreativePortfolioTemplate';
import { DeveloperPortfolioTemplate } from './DeveloperPortfolioTemplate';
import { MinimalProfessionalTemplate } from './MinimalProfessionalTemplate';
import { AimLEngineerTemplate } from './AimLEngineerTemplate';
import { ProductManagerTemplate } from './ProductManagerTemplate';
import { StudentFresherTemplate } from './StudentFresherTemplate';

interface PortfolioRendererProps {
  portfolio: RenderablePortfolio;
  recruiterMode?: boolean;
  isPublicLive?: boolean;
  onTrackEvent?: (
    eventType: 'project_click' | 'resume_download' | 'avatar_play',
    extra?: { projectName?: string }
  ) => void;
}

export function PortfolioRenderer({
  portfolio,
  recruiterMode = false,
  isPublicLive = false,
  onTrackEvent,
}: PortfolioRendererProps) {
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isPublicLive || !portfolio.userId) {
      setError('Contact submissions are enabled once the portfolio is published.');
      return;
    }
    if (website.trim().length > 0) {
      setSent(true);
      return;
    }
    if (senderName.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please enter a message of at least 10 characters.');
      return;
    }

    setSending(true);
    try {
      await submitPublicContactMessage(
        {
          portfolioId: portfolio.portfolioId,
          slug: portfolio.slug,
          title: portfolio.title,
          userId: portfolio.userId,
        },
        {
          senderName,
          senderEmail,
          subject,
          message,
        }
      );

      // Optional server-side transactional email alert if owner displays email publicly
      if (portfolio.visibility.showEmail && portfolio.profileData.email) {
        apiRequest('/api/notifications/contact-email', {
          method: 'POST',
          body: JSON.stringify({
            recipientEmail: portfolio.profileData.email,
            portfolioTitle: portfolio.title,
            senderName,
            senderEmail,
            subject: subject || 'Portfolio Inquiry',
            message,
          }),
        }).catch(() => {});
      }

      setSent(true);
      setSenderName('');
      setSenderEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDownloadResume = () => {
    if (!isPublicLive || !portfolio.resumeDownloadUrl) return;
    onTrackEvent?.('resume_download');
    const a = document.createElement('a');
    a.href = portfolio.resumeDownloadUrl;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.download = portfolio.resumeFileName || `${portfolio.slug}-resume`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const isDarkDev =
    (portfolio.templateId === 'developer-portfolio' ||
      portfolio.templateId === 'aiml-engineer') &&
    portfolio.theme.darkMode;

  const contactFormSlot = sent ? (
    <div
      className={`rounded-xl border p-6 ${
        isDarkDev
          ? 'border-emerald-800 bg-emerald-950/40 text-emerald-200'
          : 'border-emerald-200 bg-emerald-50 text-emerald-900'
      }`}
    >
      <div className="flex items-center gap-2 font-semibold text-sm">
        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        Message sent to {portfolio.profileData.fullName}
      </div>
      <p className="mt-1.5 text-xs opacity-90">
        Thank you for reaching out. Your inquiry has been delivered to their
        dashboard inbox.
      </p>
      <button
        type="button"
        onClick={() => setSent(false)}
        className="mt-3 text-xs font-medium underline"
      >
        Send another message
      </button>
    </div>
  ) : (
    <form
      onSubmit={handleSubmitContact}
      className={`space-y-3 rounded-xl border p-5 ${
        isDarkDev
          ? 'border-slate-800 bg-slate-900 text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium opacity-80">Name</label>
          <input
            type="text"
            required
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="Your name"
            className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
              isDarkDev
                ? 'border-slate-700 bg-slate-950 text-white'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-80">Email</label>
          <input
            type="email"
            required
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            placeholder="you@company.com"
            className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
              isDarkDev
                ? 'border-slate-700 bg-slate-950 text-white'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium opacity-80">
          Subject (optional)
        </label>
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Role inquiry or collaboration"
          className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
            isDarkDev
              ? 'border-slate-700 bg-slate-950 text-white'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        />
      </div>
      <div>
        <label className="block text-xs font-medium opacity-80">Message</label>
        <textarea
          required
          minLength={10}
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share role details or project scope..."
          className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
            isDarkDev
              ? 'border-slate-700 bg-slate-950 text-white'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        />
      </div>
      {error && <p className="text-xs text-rose-500">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        style={{ backgroundColor: portfolio.theme.primaryColor || '#4338ca' }}
        className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        <Send className="h-3.5 w-3.5" />
        {sending ? 'Sending...' : 'Send Message'}
      </button>
    </form>
  );

  const commonProps = {
    portfolio,
    recruiterMode,
    slug: isPublicLive ? portfolio.slug : undefined,
    onProjectClick: (projectName: string) =>
      onTrackEvent?.('project_click', { projectName }),
    onDownloadResume:
      isPublicLive &&
      portfolio.visibility.allowResumeDownload &&
      portfolio.resumeDownloadUrl
        ? handleDownloadResume
        : undefined,
    onTrackAvatarPlay: () => onTrackEvent?.('avatar_play'),
    contactFormSlot,
  };

  if (portfolio.templateId === 'creative-portfolio') {
    return <CreativePortfolioTemplate {...commonProps} />;
  }
  if (portfolio.templateId === 'developer-portfolio') {
    return <DeveloperPortfolioTemplate {...commonProps} />;
  }
  if (portfolio.templateId === 'minimal-professional') {
    return <MinimalProfessionalTemplate {...commonProps} />;
  }
  if (portfolio.templateId === 'aiml-engineer') {
    return <AimLEngineerTemplate {...commonProps} />;
  }
  if (portfolio.templateId === 'product-manager') {
    return <ProductManagerTemplate {...commonProps} />;
  }
  if (portfolio.templateId === 'student-fresher') {
    return <StudentFresherTemplate {...commonProps} />;
  }
  return <ModernProfessionalTemplate {...commonProps} />;
}

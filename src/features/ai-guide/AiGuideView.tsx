import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../state/auth-context.tsx';
import {
  aiGuideApi,
  ApiError,
  type AiGuideStatusResponse,
} from '../../infrastructure/api/client.ts';
import { Badge } from '../../components/ui/badge.tsx';
import { Button } from '../../components/ui/button.tsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card.tsx';

export interface AiGuideMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const STARTER_QUESTIONS: string[] = [
  'Why is Annexure III annual income excluded from Net Worth?',
  'How do I upload supporting documents for an entry in Annexures I–V?',
  'Why did saving a document as Verified return a 403 error?',
  'What is the difference between Pending Verification, Verified, and Waived?',
  'How does Approach B rounding work for a $0.01 discrepancy?',
  'What blockers must be cleared before Final PDF Export with UDIN?',
];

export const AiGuideView: React.FC = () => {
  const { accessMode, user, logout } = useAuth();
  const [statusInfo, setStatusInfo] = useState<AiGuideStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiGuideMessage[]>([]);
  const [draftPrompt, setDraftPrompt] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (accessMode !== 'authenticated') {
      setStatusInfo(null);
      setStatusError(null);
      return;
    }

    let cancelled = false;
    setStatusLoading(true);
    setStatusError(null);
    void aiGuideApi
      .getStatus()
      .then((res) => {
        if (!cancelled) {
          setStatusInfo(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusError(
            err instanceof Error ? err.message : 'Unable to check AI Guide readiness.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStatusLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessMode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

  const sendQuestion = async (rawText: string, appendUserBubble: boolean) => {
    const clean = rawText.trim();
    if (!clean || isSending || accessMode !== 'authenticated') return;

    setChatError(null);
    setLastFailedPrompt(null);

    if (appendUserBubble) {
      const userMsg: AiGuideMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text: clean,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setDraftPrompt('');
    }

    setIsSending(true);
    try {
      const res = await aiGuideApi.chat({
        message: clean,
        sessionId,
        contextSection: 'ai_guide',
      });
      if (res.sessionId) {
        setSessionId(res.sessionId);
      }
      const assistantMsg: AiGuideMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to reach VisaCert AI Guide. Please retry.';
      setChatError(msg);
      setLastFailedPrompt(clean);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(draftPrompt, true);
  };

  const handleRetry = () => {
    if (!lastFailedPrompt || isSending) return;
    void sendQuestion(lastFailedPrompt, false);
  };

  const handleNewConversation = () => {
    if (isSending) return;
    setMessages([]);
    setSessionId(null);
    setChatError(null);
    setLastFailedPrompt(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#0071E3]" />
              VisaCert AI Guide
            </h2>
            <Badge variant="blue">Read-Only Guidance</Badge>
            <Badge variant="outline">RAG Knowledge Base</Badge>
          </div>
          <p className="text-xs sm:text-sm text-[#6E6E73]">
            Conversational step-by-step guidance for beginner and intermediate CA practitioners using VisaCert Studio.
          </p>
        </div>

        {accessMode === 'authenticated' && messages.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSending}
            onClick={handleNewConversation}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Conversation
          </Button>
        )}
      </div>

      {/* Strict Compliance & Privacy Disclosure */}
      <div className="p-4 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] text-xs text-[#9A5B00] flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold">
            Read-Only Informational Assistant — Never Verifies Evidence or Approves Certificates
          </div>
          <p>
            The AI Guide answers workflow and policy questions from the VisaCert Studio Knowledge Base. It cannot edit financial entries, upload or verify documents, authorize waivers, or approve/export certificates. Do not paste client passport numbers, bank account numbers, or confidential client details into questions.
          </p>
        </div>
      </div>

      {accessMode !== 'authenticated' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="w-4 h-4 text-[#0071E3]" />
              Practitioner Sign-In Required
            </CardTitle>
            <CardDescription>
              VisaCert AI Guide routes exclusively through your authenticated FastAPI server session and is disabled in Guest Mode.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-[#6E6E73]">
            <p>
              Sign in with your registered CA Practitioner account (`{user ? user.email : 'Supabase Auth'}`) to ask questions and maintain a tenant-isolated session.
            </p>
            <Button type="button" size="sm" onClick={() => void logout()}>
              Go to Sign In
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chat Panel */}
          <Card className="lg:col-span-2 flex flex-col">
            <CardHeader className="border-b border-[#E5E5EA]/70 pb-4 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Ask VisaCert AI Guide</CardTitle>
                <CardDescription>
                  {statusLoading
                    ? 'Checking server connection...'
                    : statusInfo?.configured
                      ? `Connected via secure backend proxy (${statusInfo.knowledgeBase})`
                      : 'Server configuration pending (backend AI Guide credentials missing)'}
                </CardDescription>
              </div>
              {sessionId && (
                <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                  Session: {sessionId.slice(0, 8)}
                </Badge>
              )}
            </CardHeader>

            <CardContent className="p-4 sm:p-5 flex-1 flex flex-col space-y-4">
              {statusError && (
                <div
                  role="alert"
                  className="p-3 rounded-[12px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015]"
                >
                  {statusError}
                </div>
              )}

              {statusInfo && !statusInfo.configured && (
                <div
                  role="alert"
                  className="p-3.5 rounded-[12px] border border-[#F2DCB1] bg-[#FFF6E5] text-xs text-[#9A5B00]"
                >
                  VisaCert AI Guide backend proxy is installed, but the server-side AI Guide credentials are not configured on this environment yet.
                </div>
              )}

              {/* Message Transcript */}
              <div
                aria-live="polite"
                className="flex-1 min-h-[320px] max-h-[500px] overflow-y-auto space-y-3 p-3.5 rounded-[14px] border border-[#E5E5EA] bg-[#FBFBFD]"
              >
                {messages.length === 0 ? (
                  <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4 space-y-2 text-[#6E6E73]">
                    <BookOpen className="w-7 h-7 text-[#0071E3]/70" />
                    <div className="text-sm font-medium text-[#1D1D1F]">
                      Ask any question about VisaCert Studio workflows
                    </div>
                    <p className="text-xs max-w-md">
                      Select a starter topic on the right or type your own question below about Annexures I–V, Decimal rounding, evidence status, CA verification, Review &amp; Approval blockers, corrections, or UDIN rules.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      data-testid={`ai-msg-${msg.role}`}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-[14px] px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-[#0071E3] text-white'
                            : 'bg-white border border-[#E5E5EA] text-[#1D1D1F]'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] text-[#86868B] mt-1 px-1">
                        {msg.role === 'user' ? 'You' : 'VisaCert AI Guide'} • {msg.timestamp}
                      </span>
                    </div>
                  ))
                )}

                {isSending && (
                  <div className="flex items-start" data-testid="ai-guide-loading">
                    <div className="rounded-[14px] px-4 py-2.5 text-xs bg-white border border-[#E5E5EA] text-[#6E6E73] flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0071E3]" />
                      <span>Searching VisaCert Studio Knowledge Base...</span>
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              {/* Error & Retry Bar */}
              {chatError && (
                <div
                  role="alert"
                  className="p-3 rounded-[12px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{chatError}</span>
                  </span>
                  {lastFailedPrompt && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleRetry}
                      disabled={isSending}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry Last Question
                    </Button>
                  )}
                </div>
              )}

              {/* Question Form */}
              <form onSubmit={handleSubmit} className="space-y-2">
                <textarea
                  aria-label="Ask VisaCert AI Guide"
                  rows={3}
                  maxLength={2000}
                  value={draftPrompt}
                  disabled={isSending || (statusInfo !== null && !statusInfo.configured)}
                  onChange={(e) => setDraftPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendQuestion(draftPrompt, true);
                    }
                  }}
                  placeholder="Ask a workflow question (e.g., Why does Annexure IV show Pending CA Review?)..."
                  className="w-full rounded-[12px] border border-[#E5E5EA] bg-white p-3 text-xs sm:text-sm text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15 disabled:bg-[#F5F5F7]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#6E6E73]">
                    {draftPrompt.trim().length} / 2000 characters • Shift+Enter for new line
                  </span>
                  <Button
                    type="submit"
                    disabled={
                      isSending ||
                      !draftPrompt.trim() ||
                      (statusInfo !== null && !statusInfo.configured)
                    }
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSending ? 'Asking Guide...' : 'Ask AI Guide'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Starter Prompts & Scope Guard */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Suggested Topics</CardTitle>
                <CardDescription className="text-xs">
                  Click any common CA question to ask the VisaCert AI Guide.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isSending || (statusInfo !== null && !statusInfo.configured)}
                    onClick={() => void sendQuestion(q, true)}
                    className="w-full text-left p-2.5 rounded-[10px] border border-[#E5E5EA] bg-white hover:bg-[#F5F5F7] hover:border-[#0071E3]/40 text-xs text-[#1D1D1F] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Strict Boundaries</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#6E6E73] space-y-1.5">
                <p>• Zero client financial balances or passports are shared with Lyzr.</p>
                <p>• Cannot modify Annexures I–V, Evidence Register, or Review Status.</p>
                <p>• Unresolved `UNRES-*` business rules remain pending CA judgment.</p>
                <p>• UDIN checks inside VisaCert Studio remain syntax-only.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

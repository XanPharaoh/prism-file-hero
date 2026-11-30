import React, { useState, useRef } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  FileText,
  FileType2,
  Layers,
  Lock,
  Scissors,
  ShieldCheck,
  Table,
  Upload,
  Zap,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import type { ToolID } from '../../types';
import PopularToolsGrid from '../home/PopularToolsGrid';
import PricingPreview from '../home/PricingPreview';

interface ToolDashboardProps {
  onSelectTool: (toolId: string) => void;
  onSelectFilesAndTool?: (toolId: string, files: File[]) => Promise<void>;
}

const SECURITY_PILLARS = [
  {
    title: 'Local-first execution',
    desc: 'Core PDF and statement tools run in your browser. Cloud AI is a separate, explicit opt-in.',
  },
  {
    title: 'No original-document retention',
    desc: 'Prism does not store original documents. Opt-in cloud AI and limited usage metadata are described in the Privacy Policy.',
  },
  {
    title: 'Privacy controls',
    desc: 'Local processing, explicit cloud-AI consent, authenticated API routes, and server-derived entitlements reduce exposure.',
  },
  {
    title: 'Complete document toolkit',
    desc: 'Merge, split, compress, redact, OCR, convert, compare, and extract tables from one workspace.',
  },
];

const FAQS = [
  {
    q: 'What can I do with Prism File Hero?',
    a: 'Prism combines 37 browser-based document tools in one workspace: merge, split, compress, repair, redact, OCR, convert, compare, summarise, extract tables, and more.',
  },
  {
    q: 'Do my documents leave my device?',
    a: 'Standard PDF and local extraction tools run in your browser. Cloud AI is optional and only sends the pages or extracted data needed for the operation when you enable it.',
  },
  {
    q: 'Can I try it without creating an account?',
    a: 'Yes. You can run one guest task without signing up. A free account unlocks the daily signed-in allowance and keeps your settings available.',
  },
  {
    q: 'How does statement extraction stay accurate?',
    a: 'The financial engine separates dates, descriptions, credits, and debits, then checks the running balance against the closing balance. Uncertain rows are flagged for review instead of being silently accepted.',
  },
  {
    q: 'What happens when a result needs review?',
    a: 'Prism marks low-confidence or unreconciled output as a draft and explains what needs attention. You can correct the data before exporting or filing it.',
  },
  {
    q: 'How do paid plans and cancellation work?',
    a: 'Paid plans are billed through PayPal on a monthly or annual cycle. You can manage or cancel a subscription from your account panel or through PayPal; cancellation stops future renewals.',
  },
];

export default function ToolDashboard({ onSelectTool, onSelectFilesAndTool }: ToolDashboardProps) {
  const s = useAppStore();
  const [activeTab, setActiveTab] = useState<'statement' | 'merge' | 'split' | 'edit'>('statement');
  const [isDragOver, setIsDragOver] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter(
      (f) => f.type === 'application/pdf' || f.name.endsWith('.pdf')
    );
    if (!files.length) return;

    const toolMap: Record<string, ToolID> = {
      statement: 'pdf-to-excel',
      merge: 'merge',
      split: 'split',
      edit: 'metadata-edit',
    };
    const targetTool = toolMap[activeTab] || 'pdf-to-excel';

    if (onSelectFilesAndTool) {
      await onSelectFilesAndTool(targetTool, files);
    } else {
      onSelectTool(targetTool);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter(
      (f) => f.type === 'application/pdf' || f.name.endsWith('.pdf')
    );
    // Allow the same file to be chosen again after the queue is cleared: without this, re-picking an
    // identical path fires no change event and the uploader silently does nothing a second time.
    e.target.value = '';
    if (!files.length) return;

    const toolMap: Record<string, ToolID> = {
      statement: 'pdf-to-excel',
      merge: 'merge',
      split: 'split',
      edit: 'metadata-edit',
    };
    const targetTool = toolMap[activeTab] || 'pdf-to-excel';

    if (onSelectFilesAndTool) {
      await onSelectFilesAndTool(targetTool, files);
    } else {
      onSelectTool(targetTool);
    }
  };

  const handleSampleClick = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}sample-bank-statement.pdf`);
      if (!res.ok) throw new Error('Sample unavailable');
      const blob = await res.blob();
      const file = new File([blob], 'Sample_Statement.pdf', { type: 'application/pdf' });
      if (onSelectFilesAndTool) {
        await onSelectFilesAndTool('pdf-to-excel', [file]);
      } else {
        onSelectTool('pdf-to-excel');
      }
    } catch {
      onSelectTool('pdf-to-excel');
    }
  };

  const scrollToWorkbench = () => {
    const el = document.getElementById('workbench');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="w-full space-y-16 pb-20">
      {/* ── HERO: the live home page is flat white with one oversized Geist headline ── */}
      <section className="relative w-full bg-slab text-slab-ink pt-10 pb-20">
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center text-center">
          <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.6rem] font-bold tracking-tight text-slab-ink max-w-4xl leading-[1.02]">
            We make document work simple.
          </h1>

          <p className="text-base sm:text-lg text-slab-muted mt-6 max-w-2xl leading-relaxed">
            All the tools you need to convert, compress, merge, and sign PDFs right in your browser.
          </p>

          {/* Hero CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-3 mt-9">
            <button type="button" onClick={scrollToWorkbench} className="btn-run">
              <span>Try it Free</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a href="/tools.html" className="btn-quiet">
              Explore All 37 Tools
            </a>
          </div>

          {/* ── Workbench: the live site's hairline "demo window" with a mono title bar ── */}
          <div
            id="workbench"
            className="demo-window w-full max-w-5xl mt-12 overflow-hidden text-left transition-all scroll-mt-24"
          >
            <div className="demo-bar">
              <span className="traffic" aria-hidden="true">
                <i style={{ background: '#ff5f57' }} />
                <i style={{ background: '#febc2e' }} />
                <i style={{ background: '#28c840' }} />
              </span>
              <span>prism · in your browser</span>
              <span className="ml-auto">{s.batch.length} file{s.batch.length === 1 ? '' : 's'}</span>
            </div>
            {/* Top Switcher Tabs */}
            <div className="bg-surface p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-hairline">
              <button
                type="button"
                onClick={() => setActiveTab('statement')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 ${
                  activeTab === 'statement'
                    ? 'bg-surface text-accent border border-hairline'
                    : 'text-muted hover:text-ink hover:bg-surface/70'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Bank Statement to Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('merge')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 ${
                  activeTab === 'merge'
                    ? 'bg-surface text-accent shadow-sm border border-hairline'
                    : 'text-muted hover:text-ink hover:bg-surface/70'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Merge PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('split')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 ${
                  activeTab === 'split'
                    ? 'bg-surface text-accent shadow-sm border border-hairline'
                    : 'text-muted hover:text-ink hover:bg-surface/70'
                }`}
              >
                <Scissors className="w-4 h-4" />
                <span>Split PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 ${
                  activeTab === 'edit'
                    ? 'bg-surface text-accent shadow-sm border border-hairline'
                    : 'text-muted hover:text-ink hover:bg-surface/70'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Edit PDF</span>
              </button>
            </div>

            {/* Dropzone Body */}
            <div className="p-6 sm:p-8 flex flex-col space-y-5">
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload PDF document"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                data-dragging={isDragOver ? 'true' : 'false'}
                className="dropzone-dashed relative group rounded-2xl p-8 sm:p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  multiple
                  onChange={handleFileInput}
                  className="hidden"
                />

                <div className="relative w-12 h-12 rounded-xl bg-sunken border border-hairline flex items-center justify-center mb-4 text-muted group-hover:text-accent group-hover:scale-105 transition-all">
                  <Upload className="w-7 h-7" aria-hidden="true" />
                </div>

                <h3 className="font-display text-base sm:text-lg font-semibold text-ink">
                  {activeTab === 'statement'
                    ? 'Drag and drop your PDF here'
                    : `Drag and drop PDF to ${activeTab}`}
                </h3>

                <p className="font-body text-xs sm:text-sm text-muted mt-1.5">
                  or <span className="text-accent font-semibold underline underline-offset-2">choose a file</span> from your computer
                </p>

                <div className="mt-4 inline-flex items-center gap-2 bg-surface dark:bg-surface backdrop-blur-md px-3.5 py-1 rounded-full border border-hairline dark:border-hairline text-[11px] text-slate-500 dark:text-slate-400 font-mono shadow-2xs">
                  <FileText className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>PDF documents • Up to 50&nbsp;MB • Local-first</span>
                </div>

                <p className="text-xs text-slate-400 dark:text-slate-500 mt-4 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Fast, private processing right in your browser.</span>
                </p>
              </div>

              {/* Sample Statement and Format Helpers */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="font-medium">Format:</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 bg-surface dark:bg-surface backdrop-blur-md border border-slate-200/60 dark:border-hairline px-2.5 py-1 rounded-md shadow-2xs">
                    <Table className="w-3 h-3 text-emerald-600" />
                    Excel (.xlsx) / CSV / PDF
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSampleClick}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Try a Sample Statement</span>
                </button>
              </div>
            </div>
          </div>

          {/* Trust Indicators Row below Workbench */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Client-side WebAssembly</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>No original-document storage • Cloud AI opt-in</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Deterministic balance reconciliation</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. POPULAR TOOLS GRID (SMALLPDF ADAPTATION) ── */}
      <PopularToolsGrid
        onSelectTool={onSelectTool}
        onToggleAllTools={() => window.location.assign('/tools.html')}
      />

      {/* ── 4. MODULAR PRICING PREVIEW (CLEAN 2-CARD MATRIX) ── */}
      <PricingPreview
        onUpgrade={() => s.setShowUpgradeCTA(true)}
        onSelectFree={scrollToWorkbench}
      />

      {/* ── 5. 4-PILLAR TRUST & COMPLIANCE GRID ── */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8 pt-4">
        <div className="bg-slate-50/70 rounded-2xl p-8 border border-slate-200/80 dark:border-slate-800 space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 ">
              Privacy by design
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 ">
              Your financial and business documents contain sensitive records. Local tools keep them on your device; opt-in cloud AI is disclosed before use.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SECURITY_PILLARS.map((p, idx) => (
              <div
                key={idx}
                className="bg-surface backdrop-blur-xl rounded-xl p-4 border border-slate-200/60 dark:border-hairline shadow-xs hover:shadow-md hover:border-brand-400/50 dark:hover:border-brand-500/40 transition-all space-y-2"
              >
                <h3 className="text-xs font-bold text-slate-900 ">{p.title}</h3>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {p.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 6. FREQUENTLY ASKED QUESTIONS (FAQ) SECTION ── */}
      <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6 pt-4 scroll-mt-20">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-slate-900 text-balance">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = expandedFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/70 dark:border-hairline bg-surface backdrop-blur-xl overflow-hidden shadow-2xs transition-all"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${idx}`}
                  onClick={() => setExpandedFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left text-xs sm:text-sm font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {isOpen && (
                  <div
                    id={`faq-answer-${idx}`}
                    className="px-5 pb-4 text-xs text-slate-600 leading-relaxed border-t border-slate-100 dark:border-hairline pt-3"
                  >
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 7. HIGH-CONVERSION FINAL CALL TO ACTION ── */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="bg-slate-900 rounded-3xl p-8 sm:p-12 text-center text-white space-y-6 border border-slate-800 shadow-xl">
          <div className="max-w-2xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Ready to simplify your document workflow?
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-lg mx-auto">
              Convert, merge, and secure PDFs with local-first tools and opt-in cloud AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={scrollToWorkbench}
              className="px-6 py-3 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-2"
            >
              <span>Get Started Free</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSampleClick}
              className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Test with a Sample Statement</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 font-mono pt-2">
            No credit card required • Local tools stay in your browser • Cloud AI is opt-in
          </p>
        </div>
      </section>

      {/* ── 8. FOOTER ── */}
      <footer className="w-full bg-surface border-t border-slate-200/80 dark:border-slate-800 pt-10 pb-12 mt-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
            {/* Privacy note pill */}
            <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-full border border-slate-200/60 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <Lock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>Local-first processing. Cloud AI is opt-in.</span>
            </div>

            {/* Links */}
            <div className="flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <a href="#pricing" className="hover:text-slate-900 dark:hover:text-white transition-colors">Pricing</a>
              <a href="/tools.html" className="hover:text-slate-900 dark:hover:text-white transition-colors">PDF Tools</a>
              <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors">FAQ</a>
              <a href="/support.html" className="hover:text-slate-900 dark:hover:text-white transition-colors">Support</a>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 dark:text-slate-500 font-mono text-center sm:text-left">
            <p>© 2026 Prism File Hero (prismfilehero.com). All rights reserved.</p>
            <nav aria-label="Legal" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <a href="/legal.html#terms" className="hover:text-slate-900 dark:hover:text-white transition-colors">Terms of Service</a>
              <a href="/legal.html#privacy" className="hover:text-slate-900 dark:hover:text-white transition-colors">Privacy Policy</a>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}

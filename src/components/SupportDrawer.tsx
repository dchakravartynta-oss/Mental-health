import { useState, useEffect } from 'react';
import { X, Copy, Check, ExternalLink, HeartHandshake } from 'lucide-react';
import { CRISIS_RESOURCES } from '../lib/types';

interface SupportDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function SupportDrawer({ open, onClose }: SupportDrawerProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async (value: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedIndex(idx);
      window.setTimeout(() => setCopiedIndex((prev) => (prev === idx ? null : prev)), 2200);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-drawer-title"
    >
      <div
        className="absolute inset-0 bg-[#2E231D]/30 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-md bg-[#FAF5EF] border-l border-[#E3D5C5] h-full flex flex-col animate-settle">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E3D5C5]">
          <div className="flex items-center gap-2.5">
            <HeartHandshake className="w-5 h-5 text-[#B85D43]" aria-hidden="true" />
            <h2 id="support-drawer-title" className="font-display text-xl font-medium">
              Immediate Support
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support resources"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] hover:text-[#2E231D] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          <p className="text-[15px] leading-relaxed text-[#6E5A4E]">
            Hearth offers quiet, supportive listening—not medical or emergency care. If you are
            feeling unsafe, overwhelmed, or thinking about hurting yourself, reaching a live person
            right now can make a real difference.
          </p>

          <div className="divide-y divide-[#E3D5C5] border-t border-b border-[#E3D5C5]">
            {CRISIS_RESOURCES.map((item, idx) => (
              <div key={item.name} className="py-4 space-y-1.5">
                <div className="text-xs text-[#6E5A4E]">{item.region}</div>
                <div className="font-display text-[17px] font-medium text-[#2E231D]">
                  {item.name}
                </div>
                <p className="text-sm text-[#6E5A4E] leading-relaxed">{item.detail}</p>
                <div className="flex items-center gap-3 pt-2">
                  <span className="text-sm font-medium text-[#2E231D] tabular-nums">
                    {item.contact}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.copyValue, idx)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#6E5A4E] hover:text-[#2E231D] hover:bg-[#F4ECE2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedIndex === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#6A7E66]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#B85D43] hover:text-[#9F4C35] transition-colors whitespace-nowrap shrink-0 ml-auto"
                  >
                    <span>Visit</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs leading-relaxed text-[#6E5A4E]">
            In an immediate physical emergency, please call your local emergency number (such as 911
            in the US/Canada, 999 in the UK, or 000 in Australia) or go to the nearest emergency
            department.
          </p>
        </div>
      </aside>
    </div>
  );
}

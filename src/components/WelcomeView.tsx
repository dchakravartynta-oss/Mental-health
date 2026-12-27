import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { STUDIO_IMAGES } from '../lib/types';

interface WelcomeViewProps {
  onSignIn: () => Promise<void>;
  onCancelSignIn?: () => void;
  onOpenSupport: () => void;
  authError: string | null;
  signingIn: boolean;
}

export function WelcomeView({
  onSignIn,
  onCancelSignIn,
  onOpenSupport,
  authError,
  signingIn,
}: WelcomeViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF5EF] text-[#2E231D] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="w-full max-w-[1200px] mx-auto px-6 md:px-10 h-20 flex items-center justify-between gap-8 border-b border-[#E3D5C5]">
        <a
          href="#top"
          className="font-display text-2xl font-medium tracking-tight text-[#2E231D] whitespace-nowrap shrink-0"
        >
          Hearth
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm text-[#6E5A4E]">
          <a
            href="#listening"
            className="hover:text-[#2E231D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Listening
          </a>
          <a
            href="#grounding"
            className="hover:text-[#2E231D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Grounding
          </a>
          <a
            href="#journal"
            className="hover:text-[#2E231D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Journal
          </a>
          <button
            type="button"
            onClick={onOpenSupport}
            className="hover:text-[#2E231D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Support
          </button>
        </nav>

        <button
          type="button"
          onClick={() => void onSignIn()}
          disabled={signingIn}
          className="px-5 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {signingIn ? 'Signing in...' : 'Sign In'}
        </button>
      </header>

      <main id="top" className="flex-1 w-full max-w-[1200px] mx-auto px-6 md:px-10">
        {/* Two-column editorial hero */}
        <section className="py-12 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm text-[#6E5A4E] mb-5">
              Open supportive listening · Private cloud journal · Unghurried pace
            </p>
            <h1
              className="font-display font-normal tracking-tight text-[#2E231D] leading-[1.08] mb-6"
              style={{
                fontSize: 'clamp(2.4rem, 4.4vw, 3.85rem)',
                textWrap: 'balance',
              }}
            >
              A quiet room to set down what you are carrying.
            </h1>
            <p className="text-[16px] leading-[1.68] text-[#6E5A4E] max-w-[48ch] mb-8">
              Talk through what is on your mind without rush or judgment. Hearth listens closely,
              guides gentle grounding pauses, and keeps your reflections privately synced across
              every visit.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] disabled:opacity-60 text-white text-[15px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{signingIn ? 'Connecting...' : 'Sign In with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              {signingIn && onCancelSignIn ? (
                <button
                  type="button"
                  onClick={onCancelSignIn}
                  className="px-4 py-3 text-sm text-[#6E5A4E] hover:text-[#2E231D] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="px-4 py-3 text-sm text-[#6E5A4E] hover:text-[#2E231D] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Need immediate support?
                </button>
              )}
            </div>

            {authError && (
              <p
                role="alert"
                className="mt-5 text-sm text-[#A63D33] bg-[#F6E4E1] border border-[#E6C5BF] rounded-lg px-4 py-3 max-w-md"
              >
                {authError}
              </p>
            )}

            <p className="mt-8 text-xs leading-relaxed text-[#6E5A4E] max-w-[46ch]">
              Hearth is a reflective listening space and does not diagnose conditions or replace
              licensed clinical therapy. Your sessions stay private inside your personal account.
            </p>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-[#E3D5C5] bg-gradient-to-br from-[#F4ECE2] via-[#ECE0D1] to-[#E5D3C2] min-h-[320px] lg:min-h-[460px] flex items-center justify-center">
              {!heroImgFailed ? (
                <img
                  src={STUDIO_IMAGES.heroNook}
                  alt="Sunlit terracotta and cream listening studio armchair beside warm limewash walls"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="p-10 text-center">
                  <div className="font-display text-3xl text-[#B85D43]/70 mb-2">Hearth</div>
                  <p className="text-sm text-[#6E5A4E]">Quiet room, warm light</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-width 3-column practice overview below the hero split */}
        <section className="py-12 md:py-16 border-t border-[#E3D5C5] grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-12">
          <div id="listening" className="space-y-3">
            <p className="text-xs text-[#6E5A4E] tabular-nums">01. Listening Sessions</p>
            <h2 className="font-display text-2xl font-normal text-[#2E231D]">
              Room to think aloud
            </h2>
            <p className="text-[15px] leading-[1.65] text-[#6E5A4E]">
              Share whatever feels heavy, unfinished, or tangled. Replies stay warm, concise, and
              grounded—never lecturing or rushing you toward a checklist.
            </p>
          </div>

          <div id="grounding" className="space-y-3">
            <p className="text-xs text-[#6E5A4E] tabular-nums">02. Grounding Studio</p>
            <h2 className="font-display text-2xl font-normal text-[#2E231D]">
              Gentle somatic pauses
            </h2>
            <p className="text-[15px] leading-[1.65] text-[#6E5A4E]">
              When thoughts move too quickly, step into a paced visual breathing rhythm, a
              5-4-3-2-1 sensory check-in, or a quiet two-minute body scan.
            </p>
          </div>

          <div id="journal" className="space-y-3">
            <p className="text-xs text-[#6E5A4E] tabular-nums">03. Reflective Journal</p>
            <h2 className="font-display text-2xl font-normal text-[#2E231D]">
              Keep what stayed with you
            </h2>
            <p className="text-[15px] leading-[1.65] text-[#6E5A4E]">
              Turn a conversation into a personal note, write freely with thoughtful prompts, and
              revisit your moods and past entries whenever you return.
            </p>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-6 md:px-10 py-8 border-t border-[#E3D5C5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6E5A4E]">
        <span>Hearth · Private supportive listening studio</span>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={onOpenSupport}
            className="hover:text-[#2E231D] underline underline-offset-4 transition-colors cursor-pointer"
          >
            Crisis & Support Lines
          </button>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="hover:text-[#2E231D] underline underline-offset-4 transition-colors cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </footer>
    </div>
  );
}

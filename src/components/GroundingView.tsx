import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Pause, RotateCcw, Check, Menu } from 'lucide-react';
import {
  BREATHING_PATTERNS,
  JOURNAL_MOOD_OPTIONS,
  STUDIO_IMAGES,
  type CheckinActivityType,
  type JournalMood,
} from '../lib/types';
import { playSoftChime } from '../lib/audio';

interface GroundingViewProps {
  onSaveCheckin: (input: {
    activityType: CheckinActivityType;
    detail: string;
    moodAfter: JournalMood;
    note?: string;
  }) => Promise<void>;
  onOpenMobileMenu: () => void;
}

type GroundingTab = 'breathing' | 'sensory' | 'body_scan';

const BODY_SCAN_STEPS = [
  {
    title: 'Feet and floor',
    seconds: 25,
    cue: 'Notice where your feet meet the floor or chair. You do not need to change anything—just feel the steady support underneath you.',
  },
  {
    title: 'Shoulders and jaw',
    seconds: 25,
    cue: 'Let your jaw unclench slightly. Drop your shoulders a half-inch away from your ears on the next exhale.',
  },
  {
    title: 'Chest and ribs',
    seconds: 25,
    cue: 'Sense the quiet rise and fall of your ribs. Notice the warmth of the air leaving your breath.',
  },
  {
    title: 'Hands and palms',
    seconds: 25,
    cue: 'Let your fingers soften and open slightly. Notice temperature—cool air on the backs, warmth inside the palms.',
  },
  {
    title: 'Whole room',
    seconds: 20,
    cue: 'Widen your awareness gently back into the room around you. Take one unhurried breath before returning.',
  },
];

const SENSORY_PROMPTS = [
  { count: 5, sense: 'See', prompt: 'Five quiet things your eyes can rest on right now' },
  { count: 4, sense: 'Touch', prompt: 'Four textures or surfaces you can physically feel' },
  { count: 3, sense: 'Hear', prompt: 'Three faint or steady sounds around you' },
  { count: 2, sense: 'Smell', prompt: 'Two subtle scents in the air, or comforting ones you recall' },
  { count: 1, sense: 'Taste', prompt: 'One taste lingering now, or a sip of water' },
];

export function GroundingView({ onSaveCheckin, onOpenMobileMenu }: GroundingViewProps) {
  const [tab, setTab] = useState<GroundingTab>('breathing');
  const [imgFailed, setImgFailed] = useState(false);

  // Breathing state
  const [patternId, setPatternId] = useState(BREATHING_PATTERNS[0].id);
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseRemaining, setPhaseRemaining] = useState(BREATHING_PATTERNS[0].phases[0].seconds);
  const [cyclesDone, setCyclesDone] = useState(0);
  const [soundOn, setSoundOn] = useState(false);

  // Sensory state
  const [sensoryInputs, setSensoryInputs] = useState<string[]>(['', '', '', '', '']);
  const [sensoryStep, setSensoryStep] = useState(0);

  // Body scan state
  const [scanRunning, setScanRunning] = useState(false);
  const [scanIdx, setScanIdx] = useState(0);
  const [scanRemaining, setScanRemaining] = useState(BODY_SCAN_STEPS[0].seconds);
  const [scanComplete, setScanComplete] = useState(false);

  // Shared check-in save state
  const [moodAfter, setMoodAfter] = useState<JournalMood>('calm');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const pattern = BREATHING_PATTERNS.find((p) => p.id === patternId) || BREATHING_PATTERNS[0];
  const currentPhase = pattern.phases[phaseIdx] || pattern.phases[0];
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  const resetBreathing = (nextPatternId = patternId) => {
    const target = BREATHING_PATTERNS.find((p) => p.id === nextPatternId) || BREATHING_PATTERNS[0];
    setRunning(false);
    setPhaseIdx(0);
    setPhaseRemaining(target.phases[0].seconds);
    setCyclesDone(0);
  };

  // Breathing phase timer
  useEffect(() => {
    if (!running || tab !== 'breathing') return;
    const interval = window.setInterval(() => {
      setPhaseRemaining((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((curIdx) => {
          const nextIdx = (curIdx + 1) % pattern.phases.length;
          if (nextIdx === 0) {
            setCyclesDone((c) => c + 1);
          }
          const nextPhase = pattern.phases[nextIdx];
          if (soundRef.current) {
            const chimeKind =
              nextPhase.label === 'Inhale'
                ? 'inhale'
                : nextPhase.label === 'Exhale'
                  ? 'exhale'
                  : 'hold';
            playSoftChime(chimeKind);
          }
          setPhaseRemaining(nextPhase.seconds);
          return nextIdx;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, tab, pattern]);

  // Body scan timer
  useEffect(() => {
    if (!scanRunning || tab !== 'body_scan') return;
    const interval = window.setInterval(() => {
      setScanRemaining((prev) => {
        if (prev > 1) return prev - 1;
        if (scanIdx < BODY_SCAN_STEPS.length - 1) {
          const nextIdx = scanIdx + 1;
          setScanIdx(nextIdx);
          if (soundRef.current) playSoftChime('inhale');
          return BODY_SCAN_STEPS[nextIdx].seconds;
        }
        setScanRunning(false);
        setScanComplete(true);
        if (soundRef.current) playSoftChime('complete');
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [scanRunning, tab, scanIdx]);

  const handleToggleBreath = () => {
    if (!running && soundOn) {
      playSoftChime('inhale');
    }
    setRunning((r) => !r);
  };

  const handleSave = async (activityType: CheckinActivityType, detail: string, note?: string) => {
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveCheckin({
        activityType,
        detail,
        moodAfter,
        note,
      });
      setSavedNotice('Saved quietly to your history.');
      window.setTimeout(() => setSavedNotice(null), 3200);
    } finally {
      setSaving(false);
    }
  };

  const circleScale = running ? currentPhase.targetScale : 0.68;
  const phaseDurationMs = running ? currentPhase.seconds * 1000 : 600;

  return (
    <div className="flex flex-col h-full bg-[#FAF5EF] min-w-0">
      <header className="h-16 px-4 md:px-8 border-b border-[#E3D5C5] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-medium text-[#2E231D]">Grounding Studio</h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4ECE2] border border-[#E3D5C5] rounded-lg">
          {(
            [
              { id: 'breathing', label: 'Breathing' },
              { id: 'sensory', label: '5-4-3-2-1' },
              { id: 'body_scan', label: 'Body Scan' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setRunning(false);
                setScanRunning(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#FCF9F5] text-[#2E231D] shadow-xs'
                  : 'text-[#6E5A4E] hover:text-[#2E231D]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-8 md:py-10">
        <div className="max-w-[960px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Primary interactive tool */}
          <div className="lg:col-span-8 space-y-8 animate-settle">
            {tab === 'breathing' && (
              <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-3xl font-normal text-[#2E231D]">
                      {pattern.name}
                    </h2>
                    <p className="text-[15px] text-[#6E5A4E] max-w-md">{pattern.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSoundOn((s) => !s)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E3D5C5] bg-[#FCF9F5] text-xs font-medium text-[#6E5A4E] hover:text-[#2E231D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {soundOn ? (
                      <Volume2 className="w-4 h-4 text-[#B85D43]" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{soundOn ? 'Chime on' : 'Chime off'}</span>
                  </button>
                </div>

                {/* Rhythm selector */}
                <div className="flex flex-wrap gap-2">
                  {BREATHING_PATTERNS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPatternId(p.id);
                        resetBreathing(p.id);
                      }}
                      className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        patternId === p.id
                          ? 'bg-[#B85D43] text-white border-[#B85D43]'
                          : 'bg-[#FCF9F5] text-[#6E5A4E] border-[#E3D5C5] hover:border-[#D4C1AC] hover:text-[#2E231D]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                {/* Animated terracotta/sage breathing vessel */}
                <div className="bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl py-12 px-6 flex flex-col items-center justify-center">
                  <div className="relative w-56 h-56 flex items-center justify-center mb-8">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#E6ECE4] border border-[#CFD9CC]"
                      style={{
                        transform: `scale(${circleScale})`,
                        transition: `transform ${phaseDurationMs}ms cubic-bezier(0.37, 0, 0.63, 1)`,
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-6 rounded-full bg-[#F1DFD7] opacity-80"
                      style={{
                        transform: `scale(${circleScale})`,
                        transition: `transform ${phaseDurationMs}ms cubic-bezier(0.37, 0, 0.63, 1)`,
                      }}
                    />
                    <div className="relative z-10 text-center">
                      <div className="font-display text-2xl text-[#2E231D]">
                        {running ? currentPhase.label : 'Ready'}
                      </div>
                      <div className="text-3xl font-medium text-[#B85D43] tabular-nums mt-1">
                        {running ? phaseRemaining : currentPhase.seconds}s
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleBreath}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{running ? 'Pause' : 'Begin breathing'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => resetBreathing()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E3D5C5] bg-[#FAF5EF] hover:bg-[#F4ECE2] text-sm text-[#6E5A4E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="mt-5 text-xs text-[#6E5A4E] tabular-nums">
                    Completed rounds: {cyclesDone} · {pattern.phases.map((p) => `${p.label} ${p.seconds}s`).join(' · ')}
                  </div>
                </div>
              </div>
            )}

            {tab === 'sensory' && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h2 className="font-display text-3xl font-normal text-[#2E231D]">
                    5-4-3-2-1 Sensory Check-In
                  </h2>
                  <p className="text-[15px] text-[#6E5A4E] max-w-lg">
                    When your thoughts feel far ahead, gently name what is physically here in the
                    room around you.
                  </p>
                </div>

                <div className="bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl p-6 md:p-8 space-y-6">
                  <div className="flex items-center gap-2 border-b border-[#E3D5C5] pb-4 overflow-x-auto">
                    {SENSORY_PROMPTS.map((item, idx) => (
                      <button
                        key={item.sense}
                        type="button"
                        onClick={() => setSensoryStep(idx)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          sensoryStep === idx
                            ? 'bg-[#B85D43] text-white'
                            : sensoryInputs[idx].trim()
                              ? 'bg-[#E6ECE4] text-[#2E231D]'
                              : 'text-[#6E5A4E] hover:bg-[#F4ECE2]'
                        }`}
                      >
                        {item.count}. {item.sense}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    <div className="text-xs text-[#6E5A4E] tabular-nums">
                      Step {sensoryStep + 1} of 5 · {SENSORY_PROMPTS[sensoryStep].sense}
                    </div>
                    <h3 className="font-display text-2xl font-normal text-[#2E231D]">
                      {SENSORY_PROMPTS[sensoryStep].prompt}
                    </h3>
                    <textarea
                      value={sensoryInputs[sensoryStep]}
                      onChange={(e) => {
                        const next = [...sensoryInputs];
                        next[sensoryStep] = e.target.value;
                        setSensoryInputs(next);
                      }}
                      rows={4}
                      maxLength={240}
                      placeholder="Write a few quiet words…"
                      className="w-full rounded-xl border border-[#D4C1AC] bg-[#FAF5EF] px-4 py-3 text-[15px] leading-relaxed text-[#2E231D] placeholder:text-[#6E5A4E]/70 focus:outline-none focus:border-[#B85D43]"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setSensoryStep((s) => Math.max(0, s - 1))}
                      disabled={sensoryStep === 0}
                      className="px-4 py-2 rounded-lg text-sm text-[#6E5A4E] hover:bg-[#F4ECE2] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    {sensoryStep < 4 ? (
                      <button
                        type="button"
                        onClick={() => setSensoryStep((s) => Math.min(4, s + 1))}
                        className="px-5 py-2 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors cursor-pointer"
                      >
                        Next sense
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSensoryInputs(['', '', '', '', ''])}
                        className="px-4 py-2 rounded-lg border border-[#E3D5C5] text-xs font-medium text-[#6E5A4E] hover:bg-[#F4ECE2] cursor-pointer"
                      >
                        Clear notes
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'body_scan' && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h2 className="font-display text-3xl font-normal text-[#2E231D]">
                    Two-Minute Body Scan
                  </h2>
                  <p className="text-[15px] text-[#6E5A4E] max-w-lg">
                    A quiet guided pause moving slowly from your feet to the room around you.
                  </p>
                </div>

                <div className="bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl p-8 space-y-6 text-center">
                  <div className="text-xs text-[#6E5A4E] tabular-nums">
                    {scanComplete
                      ? 'Complete'
                      : `Focus ${scanIdx + 1} of ${BODY_SCAN_STEPS.length} · ${scanRemaining}s`}
                  </div>
                  <h3 className="font-display text-3xl font-normal text-[#2E231D]">
                    {scanComplete ? 'Quietly back in your body' : BODY_SCAN_STEPS[scanIdx].title}
                  </h3>
                  <p className="text-[15.5px] leading-[1.7] text-[#6E5A4E] max-w-[46ch] mx-auto">
                    {scanComplete
                      ? 'Take one more gentle breath. Nothing else needs to be rushed right now.'
                      : BODY_SCAN_STEPS[scanIdx].cue}
                  </p>

                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (scanComplete) {
                          setScanComplete(false);
                          setScanIdx(0);
                          setScanRemaining(BODY_SCAN_STEPS[0].seconds);
                          setScanRunning(true);
                        } else {
                          setScanRunning((r) => !r);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {scanRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>
                        {scanComplete
                          ? 'Begin again'
                          : scanRunning
                            ? 'Pause'
                            : 'Start two-minute scan'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScanRunning(false);
                        setScanComplete(false);
                        setScanIdx(0);
                        setScanRemaining(BODY_SCAN_STEPS[0].seconds);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E3D5C5] bg-[#FAF5EF] hover:bg-[#F4ECE2] text-sm text-[#6E5A4E] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Save check-in bar */}
            <div className="border-t border-[#E3D5C5] pt-6 space-y-4">
              <div className="text-xs text-[#6E5A4E]">How do you feel after pausing?</div>
              <div className="flex flex-wrap gap-2">
                {JOURNAL_MOOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMoodAfter(opt.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      moodAfter === opt.value
                        ? 'bg-[#6A7E66] text-white border-[#6A7E66]'
                        : 'bg-[#FCF9F5] text-[#6E5A4E] border-[#E3D5C5] hover:border-[#D4C1AC] hover:text-[#2E231D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const detail =
                      tab === 'breathing'
                        ? `${pattern.name} (${cyclesDone} rounds)`
                        : tab === 'sensory'
                          ? '5-4-3-2-1 sensory check-in'
                          : 'Two-minute body scan';
                    const note =
                      tab === 'sensory'
                        ? sensoryInputs
                            .map((val, i) =>
                              val.trim() ? `${SENSORY_PROMPTS[i].sense}: ${val.trim()}` : ''
                            )
                            .filter(Boolean)
                            .join(' | ')
                        : undefined;
                    void handleSave(tab, detail, note);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2E231D] hover:bg-[#43352D] disabled:opacity-60 text-[#FAF5EF] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Saving…' : 'Log this pause'}</span>
                </button>
                {savedNotice && <span className="text-xs text-[#6A7E66]">{savedNotice}</span>}
              </div>
            </div>
          </div>

          {/* Quiet editorial photograph column */}
          <div className="hidden lg:block lg:col-span-4">
            <div className="rounded-2xl overflow-hidden border border-[#E3D5C5] bg-gradient-to-br from-[#F4ECE2] to-[#E5D5C4] aspect-[3/4]">
              {!imgFailed ? (
                <img
                  src={STUDIO_IMAGES.groundingShadow}
                  alt="Warm olive leaf shadow across cream limewash wall above a terracotta clay vessel"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-[#6E5A4E]">
                  Quiet light, steady breath
                </div>
              )}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#6E5A4E]">
              Even sixty seconds of unhurried breathing signals safety to a tense nervous system.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

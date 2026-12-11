import { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallAppBanner() {
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIOS, setIsIOS] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    setIsIOS(ios);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (isStandalone || dismissed) return null;
  if (!isIOS && !deferredPrompt) return null;

  const handleAndroidInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[#1C1C1E]">
              Install 366 Ops on your phone
            </div>
            <div className="truncate text-[12px] text-[#8E8E93]">
              {isIOS
                ? 'Add to Home Screen for full-screen iPhone app'
                : 'Install for quick Home Screen access'}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {deferredPrompt ? (
            <button
              type="button"
              onClick={handleAndroidInstall}
              className="flex h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIosGuide(true)}
              className="flex h-9 items-center rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
            >
              How to Add
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss install banner"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E93]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-[#1C1C1E]">Add to iPhone Home Screen</h2>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="text-[15px] font-semibold text-[#007AFF]"
              >
                Done
              </button>
            </div>
            <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white">
              <div className="flex items-center gap-3.5 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF]">
                  <Share className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-[#1C1C1E]">
                    1. Tap the Share button
                  </div>
                  <div className="text-[13px] text-[#8E8E93]">
                    Located at the bottom bar of Safari
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3.5 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#34C759]/15 text-[#248A3D]">
                  <PlusSquare className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-[#1C1C1E]">
                    2. Tap &ldquo;Add to Home Screen&rdquo;
                  </div>
                  <div className="text-[13px] text-[#8E8E93]">
                    Scroll down in the Share menu, then tap Add
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

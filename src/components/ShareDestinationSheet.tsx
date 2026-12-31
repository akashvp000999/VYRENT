import { useState } from 'react';
import { ChevronRight, ClipboardPaste, Link2 } from 'lucide-react';
import { TabIcon, type TabIconName } from './TabIcon';
import { extractShareTextAndUrl, parseLinkInfo } from '../utils/linkParser';

interface ShareDestinationSheetProps {
  open: boolean;
  initialUrl?: string | null;
  initialTitle?: string | null;
  onClose: () => void;
  onSelectDestination: (
    destination: 'People' | 'Notes' | 'Want to Buy' | 'Website',
    url: string | null,
    title: string | null
  ) => void;
}

const DESTINATIONS: Array<{
  title: 'People' | 'Notes' | 'Want to Buy' | 'Website';
  subtitle: string;
  iconName?: TabIconName;
}> = [
  {
    title: 'People',
    subtitle: 'Keep track of people',
    iconName: 'people',
  },
  {
    title: 'Notes',
    subtitle: 'Notes, graphs & drawing',
    iconName: 'notes',
  },
  {
    title: 'Want to Buy',
    subtitle: 'Save things you want',
    iconName: 'want-to-buy',
  },
  {
    title: 'Website',
    subtitle: 'Save useful links',
    iconName: 'website',
  },
];

export function ShareDestinationSheet({
  open,
  initialUrl,
  initialTitle,
  onClose,
  onSelectDestination,
}: ShareDestinationSheetProps) {
  const [urlInput, setUrlInput] = useState(initialUrl ?? '');

  if (!open) return null;

  const parsed = parseLinkInfo(urlInput, '');

  const handlePaste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) setUrlInput(text);
    } catch {
      // Clipboard read may be blocked without permission
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dest-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
        <h2
          id="share-dest-title"
          className="text-lg font-bold text-white mb-3"
        >
          Where to add?
        </h2>

        <div className="relative flex items-center">
          <label htmlFor="shared-link-input" className="sr-only">
            Paste link (optional)
          </label>
          <input
            id="shared-link-input"
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste link (optional)"
            className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] pl-4 pr-11 py-3.5 text-[14.5px] text-white placeholder-[#6E6E73] outline-none transition-colors"
          />
          <button
            type="button"
            onClick={handlePaste}
            aria-label="Paste from clipboard"
            className="absolute right-2 p-2 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
          >
            <ClipboardPaste className="w-5 h-5" />
          </button>
        </div>

        {parsed && (
          <div className="mt-2.5 px-3 py-2.5 rounded-xl bg-[#181818] border border-[#2C2C2E] flex items-center gap-2.5">
            <Link2 className="w-4 h-4 text-white shrink-0" />
            <span className="text-[13px] text-[#D1D1D6] truncate">
              {parsed.suggestedName} · {parsed.host}
            </span>
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {DESTINATIONS.map(({ title, subtitle, iconName }) => (
            <button
              key={title}
              type="button"
              onClick={() => {
                const trimmed = urlInput.trim();
                const { url: extractedUrl, titleHint } =
                  extractShareTextAndUrl(trimmed);
                const finalUrl = trimmed ? extractedUrl ?? trimmed : null;
                setUrlInput('');
                onSelectDestination(
                  title,
                  finalUrl,
                  initialTitle ?? titleHint ?? null
                );
              }}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-[#0E0E0E] border border-[#242424] hover:bg-[#181818] transition-colors text-left cursor-pointer"
            >
              {iconName && <TabIcon name={iconName} className="w-7 h-7" />}
              <div className="flex-1 min-w-0">
                <div className="text-[15.5px] font-semibold text-white">
                  {title}
                </div>
                <div className="text-xs text-[#8E8E93] mt-0.5">{subtitle}</div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#8E8E93] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

import { ArrowLeft, Code2, ExternalLink } from 'lucide-react';
import logoImg from '../assets/logo.png';

interface AboutScreenProps {
  onBack: () => void;
}

const INSTAGRAM_URL = 'https://www.instagram.com/akashvp09/';
const GITHUB_URL = 'https://github.com/akashvp000999';

function InstagramGlyph() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AboutScreen({ onBack }: AboutScreenProps) {
  const details = [
    { label: 'Version', value: '2.0.0' },
    { label: 'Build', value: '2' },
    { label: 'Platform', value: 'Web · Android · iOS' },
    { label: 'Storage', value: 'On-device only' },
  ];

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-lg mx-auto px-4 pb-10">
        <header className="h-14 flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-bold">About</h1>
        </header>

        <div className="mt-1 space-y-4">
          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] p-5">
            <div className="flex items-center gap-3.5">
              <img
                src={logoImg}
                alt="VYRENT logo"
                className="w-[52px] h-[52px] rounded-xl object-cover border border-[#242424]"
              />
              <div className="min-w-0">
                <h2 className="text-[22px] font-extrabold leading-tight">
                  VYRENT
                </h2>
                <p className="text-[13.5px] text-[#8E8E93] mt-0.5">
                  Everything stays on your device.
                </p>
              </div>
            </div>

            <div className="my-4 h-px bg-[#1E1E1E]" />

            <dl className="space-y-2.5">
              {details.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between text-sm"
                >
                  <dt className="text-[#8E8E93]">{row.label}</dt>
                  <dd className="text-white font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] overflow-hidden">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors"
            >
              <span className="text-white shrink-0">
                <InstagramGlyph />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] text-[#8E8E93]">Creator</div>
                <div className="text-base font-semibold text-white">
                  @akashvp09
                </div>
              </div>
              <ExternalLink className="w-[18px] h-[18px] text-[#8E8E93]" />
            </a>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors"
            >
              <Code2 className="w-6 h-6 text-white shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] text-[#8E8E93]">GitHub</div>
                <div className="text-base font-semibold text-white">
                  akashvp000999
                </div>
              </div>
              <ExternalLink className="w-[18px] h-[18px] text-[#8E8E93]" />
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}

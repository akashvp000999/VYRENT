import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bug,
  Camera,
  ChevronRight,
  Download,
  ExternalLink,
  HardDrive,
  Info,
  Lightbulb,
  Lock,
  MessageCircleHeart,
  MessageSquare,
  Pencil,
  Share2,
  Star,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/vault';
import { triggerHaptic } from '../utils/haptics';
import { IMAGE_INPUT_ACCEPT, loadCompatibleImage } from '../utils/imageLoader';
import {
  exportFullVaultJson,
  importFullVaultBackup,
  loadStarredApp,
  saveStarredApp,
} from '../utils/storage';

interface ProfileScreenProps {
  profile: UserProfile;
  lockEnabled: boolean;
  onSaveProfile: (profile: UserProfile) => void;
  onBackupImported?: () => void;
  onBack: () => void;
  onOpenSecurity: () => void;
  onOpenAbout: () => void;
  onToast: (message: string) => void;
}

const REPO_URL = 'https://github.com/akashvp000999/data_vault';
const GITHUB_ASSET_URL =
  'https://github.com/akashvp000999/data_vault/releases/download/v1.0.0/DataVault-v1.0.0.apk';

function buildIssueTemplateUrl(
  templateFile: string,
  title: string,
  labels: string,
  body: string
): string {
  const params = new URLSearchParams({
    template: templateFile,
    title,
    labels,
    body,
  });
  return `${REPO_URL}/issues/new?${params.toString()}`;
}

const FEEDBACK_TEMPLATES = [
  {
    id: 'bug',
    title: 'Bug Report',
    description: 'Report a glitch, crash, or broken behavior',
    icon: Bug,
    url: buildIssueTemplateUrl(
      'bug_report.yml',
      '[Bug]: ',
      'bug',
      [
        '### What happened?',
        '',
        '### Steps to reproduce',
        '1. Open VYRENT',
        '2. Go to ',
        '3. Tap ',
        '',
        '### Expected behavior',
        '',
        '### Platform & App Version',
        '- Platform: Android APK / Mobile Web / Desktop Web',
        '- Version: v1.0.0',
      ].join('\n')
    ),
  },
  {
    id: 'feature',
    title: 'Feature Request',
    description: 'Suggest a new feature or improvement',
    icon: Lightbulb,
    url: buildIssueTemplateUrl(
      'feature_request.yml',
      '[Feature]: ',
      'enhancement',
      [
        '### Feature summary',
        '',
        '### Why would this help?',
        '',
        '### Design notes or examples (optional)',
        '',
      ].join('\n')
    ),
  },
  {
    id: 'feedback',
    title: 'General Feedback',
    description: 'Share thoughts, ideas, or questions',
    icon: MessageCircleHeart,
    url: buildIssueTemplateUrl(
      'general_feedback.yml',
      '[Feedback]: ',
      'feedback',
      [
        '### Feedback topic',
        '- [ ] General thoughts',
        '- [ ] Design & usability',
        '- [ ] Privacy & security',
        '- [ ] Question / Help',
        '',
        '### Your feedback',
        '',
        '### Overall experience (1-5)',
        '',
      ].join('\n')
    ),
  },
] as const;

export function ProfileScreen({
  profile,
  lockEnabled,
  onSaveProfile,
  onBackupImported,
  onBack,
  onOpenSecurity,
  onOpenAbout,
  onToast,
}: ProfileScreenProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null | undefined>(
    undefined
  );
  const [starred, setStarred] = useState<boolean>(() => loadStarredApp());
  const [draftName, setDraftName] = useState(profile.name);
  const [draftImage, setDraftImage] = useState<string | null>(
    profile.imageDataUrl
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(profile.name);
    setDraftImage(profile.imageDataUrl);
  }, [profile.name, profile.imageDataUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewImage !== undefined) {
        setPreviewImage(undefined);
      } else if (backupOpen) {
        setBackupOpen(false);
      } else if (feedbackOpen) {
        setFeedbackOpen(false);
      } else if (editOpen) {
        setEditOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImage, backupOpen, feedbackOpen, editOpen]);

  const openEdit = () => {
    setDraftName(profile.name);
    setDraftImage(profile.imageDataUrl);
    setEditOpen(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const loaded = await loadCompatibleImage(file);
    if (!loaded.ok || !loaded.dataUrl) {
      triggerHaptic('error', true);
      onToast(loaded.error || 'Could not load this image');
      return;
    }
    setDraftImage(loaded.dataUrl);
    // Auto-save immediately — no need to tap Save
    onSaveProfile({
      name: draftName.trim(),
      imageDataUrl: loaded.dataUrl,
    });
    triggerHaptic('success', true);
    onToast('Profile photo saved');
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportFullVaultJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vyrent-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupOpen(false);
      triggerHaptic('success', true);
      onToast('Full backup exported (including files, PDFs & images)');
    } catch {
      triggerHaptic('error', true);
      onToast('Could not export backup');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const result = await importFullVaultBackup(raw);
      if (result.ok) {
        if (result.data?.profile) {
          onSaveProfile(result.data.profile);
        }
        if (typeof result.data?.starred === 'boolean') {
          setStarred(result.data.starred);
        }
        onBackupImported?.();
        setBackupOpen(false);
        triggerHaptic('success', true);
        onToast(result.summary);
      } else {
        triggerHaptic('error', true);
        onToast(result.summary);
      }
    };
    reader.onerror = () => {
      triggerHaptic('error', true);
      onToast('Could not read backup file');
    };
    reader.readAsText(file);
  };

  const handleStarAppClick = () => {
    setStarred(true);
    saveStarredApp(true);
    triggerHaptic('success', true);
  };

  const handleShare = async () => {
    const shareText = `Download VYRENT (GitHub Release Asset): ${GITHUB_ASSET_URL}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'VYRENT',
          text: shareText,
          url: GITHUB_ASSET_URL,
        });
        triggerHaptic('success', true);
        return;
      } catch {
        // Fallback to clipboard below
      }
    }
    try {
      await navigator.clipboard.writeText(GITHUB_ASSET_URL);
      triggerHaptic('success', true);
      onToast('GitHub asset link copied');
    } catch {
      onToast('Asset link ready: ' + GITHUB_ASSET_URL);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-lg mx-auto px-4 pb-10">
        <header className="h-14 flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </header>

        <div className="space-y-4">
          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] p-4 flex items-center gap-4">
            <button
              type="button"
              onClick={() => setPreviewImage(profile.imageDataUrl ?? null)}
              aria-label="View profile photo"
              className="w-16 h-16 rounded-full bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center border border-[#2E2E2E] cursor-pointer hover:opacity-90 transition-opacity"
            >
              {profile.imageDataUrl ? (
                <img
                  src={profile.imageDataUrl}
                  alt={profile.name || 'Profile avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-[#8E8E93]" />
              )}
            </button>

            <div className="flex-1 min-w-0">
              {profile.name.trim() && (
                <div className="text-[17px] font-semibold text-white truncate mb-1">
                  {profile.name}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[13.5px] text-[#B0B0B0]">
                <BadgeCheck className="w-4 h-4 shrink-0" />
                <span className="truncate">Premium · Personal</span>
              </div>
            </div>

            <button
              type="button"
              onClick={openEdit}
              aria-label="Edit profile"
              className="p-2.5 rounded-full text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer"
            >
              <Pencil className="w-5 h-5" />
            </button>
          </section>

          <section className="bg-[#0E0E0E] border border-[#242424] rounded-[20px] overflow-hidden">
            <button
              type="button"
              onClick={onOpenSecurity}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <Lock className="w-5 h-5 text-white shrink-0" />
              <span className="flex-1 text-base text-white">App Lock</span>
              <span className="text-xs text-[#8E8E93] mr-1">
                {lockEnabled ? 'On' : 'Off'}
              </span>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <HardDrive className="w-5 h-5 text-white shrink-0" />
              <span className="flex-1 text-base text-white">Backup</span>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleStarAppClick}
              aria-label="Star app"
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <Star
                className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                  starred
                    ? 'text-amber-400 fill-amber-400 scale-110'
                    : 'text-white'
                }`}
              />
              <span className="flex-1 text-base text-white">Star app</span>
            </a>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <MessageSquare className="w-5 h-5 text-white shrink-0" />
              <span className="flex-1 text-base text-white">Send feedback</span>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <button
              type="button"
              onClick={handleShare}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <Share2 className="w-5 h-5 text-white shrink-0" />
              <span className="flex-1 text-base text-white">Share</span>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>

            <div className="mx-5 h-px bg-[#1E1E1E]" />

            <button
              type="button"
              onClick={onOpenAbout}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-[#161616] transition-colors text-left cursor-pointer"
            >
              <Info className="w-5 h-5 text-white shrink-0" />
              <span className="flex-1 text-base text-white">About</span>
              <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
            </button>
          </section>
        </div>
      </div>

      {/* Backup Import / Export Sheet */}
      {backupOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="backup-sheet-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setBackupOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="backup-sheet-title"
                className="text-lg font-semibold text-white"
              >
                Backup
              </h2>
              <button
                type="button"
                onClick={() => setBackupOpen(false)}
                aria-label="Close backup menu"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[13px] text-[#8E8E93] mb-4">
              Includes everything on your device: people, photos, PDFs, audio,
              documents, categories, relations, notes, graphs, drawings,
              shopping items, and websites.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="w-full flex items-center gap-3.5 px-4 py-4 rounded-[16px] bg-[#181818] border border-[#282828] hover:bg-[#222222] transition-colors text-left cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15.5px] font-semibold text-white">
                    Export backup
                  </div>
                  <div className="text-[12.5px] text-[#8E8E93]">
                    Download everything including files & PDFs
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8E8E93]" />
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="w-full flex items-center gap-3.5 px-4 py-4 rounded-[16px] bg-[#181818] border border-[#282828] hover:bg-[#222222] transition-colors text-left cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#2A2A2D] text-white flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15.5px] font-semibold text-white">
                    Import backup
                  </div>
                  <div className="text-[12.5px] text-[#8E8E93]">
                    Restore from a saved JSON file
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8E8E93]" />
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>
      )}

      {/* Feedback Templates Sheet */}
      {feedbackOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-sheet-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setFeedbackOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="feedback-sheet-title"
                className="text-lg font-semibold text-white"
              >
                Send feedback
              </h2>
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                aria-label="Close feedback menu"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[13px] text-[#8E8E93] mb-4">
              Choose a GitHub template to open an issue directly.
            </p>
            <div className="space-y-2.5">
              {FEEDBACK_TEMPLATES.map(({ id, title, description, icon: Icon, url }) => (
                <a
                  key={id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setFeedbackOpen(false)}
                  className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-[16px] bg-[#181818] border border-[#282828] hover:bg-[#222222] transition-colors"
                >
                  <span className="w-10 h-10 rounded-full bg-[#242426] text-white flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold text-white">
                      {title}
                    </div>
                    <div className="text-[12.5px] text-[#8E8E93] truncate">
                      {description}
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-[#8E8E93] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Sheet */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setEditOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-5" />
            <h2
              id="edit-profile-title"
              className="text-lg font-semibold text-white text-center mb-5"
            >
              Edit Profile
            </h2>

            <div className="flex flex-col items-center mb-5">
              <div className="relative w-[84px] h-[84px]">
                <button
                  type="button"
                  onClick={() => setPreviewImage(draftImage ?? null)}
                  aria-label="Enlarge profile photo"
                  className="w-[84px] h-[84px] rounded-full overflow-hidden flex items-center justify-center bg-[#242424] border border-[#2E2E2E] cursor-pointer hover:opacity-90 transition-opacity"
                >
                  {draftImage ? (
                    <img
                      src={draftImage}
                      alt="Draft avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-9 h-9 text-[#8E8E93]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  aria-label="Change profile photo"
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white text-black flex items-center justify-center shadow-md cursor-pointer hover:bg-[#E5E5EA] transition-colors"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={IMAGE_INPUT_ACCEPT}
                className="hidden"
                onChange={handleImagePick}
              />
              {draftImage && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftImage(null);
                    onSaveProfile({ name: draftName.trim(), imageDataUrl: null });
                    triggerHaptic('selection', true);
                    onToast('Photo removed');
                  }}
                  className="mt-2 text-[13px] text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  Remove photo
                </button>
              )}
            </div>

            <label htmlFor="profile-name-input" className="sr-only">
              Your name
            </label>
            <input
              id="profile-name-input"
              type="text"
              value={draftName}
              onChange={(e) => {
                const nextName = e.target.value;
                setDraftName(nextName);
                onSaveProfile({
                  name: nextName.trim(),
                  imageDataUrl: draftImage,
                });
              }}
              placeholder="Your name"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15.5px] text-white placeholder-[#6E6E73] outline-none transition-colors"
            />
            <p className="text-[11.5px] text-[#8E8E93] text-center mt-2">
              Changes save automatically
            </p>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  onSaveProfile({
                    name: draftName.trim(),
                    imageDataUrl: draftImage,
                  });
                  setEditOpen(false);
                  triggerHaptic('success', true);
                }}
                className="w-full py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Profile Photo Viewer */}
      {previewImage !== undefined && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Profile photo preview"
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col items-center justify-center p-6"
          onClick={() => setPreviewImage(undefined)}
        >
          <button
            type="button"
            onClick={() => setPreviewImage(undefined)}
            aria-label="Close photo preview"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-[#1E1E1E] text-white flex items-center justify-center hover:bg-[#2C2C2E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {previewImage ? (
              <img
                src={previewImage}
                alt={profile.name || 'Enlarged profile photo'}
                className="max-w-[92vw] max-h-[80vh] w-auto h-auto rounded-2xl object-contain border border-[#2E2E2E] bg-[#0A0A0A]"
              />
            ) : (
              <div className="w-60 h-60 rounded-2xl bg-[#1A1A1A] border border-[#2E2E2E] flex flex-col items-center justify-center gap-3 text-[#8E8E93]">
                <User className="w-20 h-20" />
                <span className="text-sm">No profile photo set</span>
              </div>
            )}
            {profile.name.trim() && (
              <p className="mt-4 text-base font-semibold text-white">
                {profile.name}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

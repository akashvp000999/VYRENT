import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Lock,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { AboutScreen } from './components/AboutScreen';
import { LinkVaultScreen } from './components/LinkVaultScreen';
import { LockScreen } from './components/LockScreen';
import { NotesScreen } from './components/notes/NotesScreen';
import { PeopleAppScreen } from './components/PeopleAppScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { SecurityScreen } from './components/SecurityScreen';
import { ShareDestinationSheet } from './components/ShareDestinationSheet';
import { TabIcon, type TabIconName } from './components/TabIcon';
import { Toast } from './components/Toast';
import {
  WANT_TO_BUY_CONFIG,
  WEBSITE_CONFIG,
  type AppScreen,
  type UserProfile,
} from './types/vault';
import { triggerHaptic } from './utils/haptics';
import { extractShareTextAndUrl } from './utils/linkParser';
import { requestPersistentStorage } from './utils/persistence';
import {
  isBiometricPromptActive,
  loadSecurityConfig,
  saveSecurityConfig,
  shouldLockOnInitialOpen,
  shouldLockOnResume,
  type SecurityConfig,
} from './utils/security';
import {
  hydrateUserProfile,
  loadLinkItems,
  loadNotes,
  loadPeopleData,
  loadUserProfile,
  saveUserProfile,
  WANT_TO_BUY_KEY,
  WEBSITE_KEY,
} from './utils/storage';
import { searchAllVault, type GlobalSearchResult } from './utils/vaultSearch';

const CATEGORIES: Array<{
  title: 'People' | 'Notes' | 'Want to Buy' | 'Website';
  subtitle: string;
  iconName?: TabIconName;
  enabled: boolean;
}> = [
  {
    title: 'People',
    subtitle: 'Keep track of people',
    iconName: 'people',
    enabled: true,
  },
  {
    title: 'Notes',
    subtitle: 'Notes, graphs & Memo',
    iconName: 'notes',
    enabled: true,
  },
  {
    title: 'Want to Buy',
    subtitle: 'Save things you want',
    iconName: 'want-to-buy',
    enabled: true,
  },
  {
    title: 'Website',
    subtitle: 'Save useful links',
    iconName: 'website',
    enabled: true,
  },
];

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [prevScreen, setPrevScreen] = useState<AppScreen>('home');
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [security, setSecurity] = useState<SecurityConfig>(() =>
    loadSecurityConfig()
  );
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    shouldLockOnInitialOpen(loadSecurityConfig())
  );
  const securityRef = useRef(security);
  useEffect(() => {
    securityRef.current = security;
  }, [security]);

  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const [sharedTitle, setSharedTitle] = useState<string | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [quickMemoLaunch, setQuickMemoLaunch] = useState(false);
  const [homeQuery, setHomeQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const handleSecurityChange = useCallback((next: SecurityConfig) => {
    securityRef.current = next;
    setSecurity(next);
    saveSecurityConfig(next);
  }, []);

  const handleUnlock = useCallback(() => {
    const current = securityRef.current;
    handleSecurityChange({ ...current, lastBackgroundAt: null });
    setIsLocked(false);
    triggerHaptic('success', true);
  }, [handleSecurityChange]);

  const handleLockNow = useCallback(() => {
    const current = securityRef.current;
    handleSecurityChange({ ...current, lastBackgroundAt: Date.now() });
    setIsLocked(true);
    triggerHaptic('medium', true);
  }, [handleSecurityChange]);

  useEffect(() => {
    const markBackgrounded = () => {
      const current = securityRef.current;
      if (!current.pinEnabled) return;
      const now = Date.now();
      if (current.autoLockDelayMs === 0) {
        handleSecurityChange({ ...current, lastBackgroundAt: now });
        setIsLocked(true);
      } else if (current.lastBackgroundAt === null) {
        handleSecurityChange({ ...current, lastBackgroundAt: now });
      }
    };

    const checkResume = () => {
      const current = securityRef.current;
      if (!current.pinEnabled) return;
      if (shouldLockOnResume(current, Date.now())) {
        setIsLocked(true);
      } else if (current.lastBackgroundAt !== null) {
        handleSecurityChange({ ...current, lastBackgroundAt: null });
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        markBackgrounded();
      } else {
        checkResume();
      }
    };

    const onBlur = () => {
      if (isBiometricPromptActive()) return;
      markBackgrounded();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', markBackgrounded);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', checkResume);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', markBackgrounded);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', checkResume);
    };
  }, [handleSecurityChange]);

  useEffect(() => {
    void requestPersistentStorage();
    void hydrateUserProfile().then((hydrated) => {
      setProfile(hydrated);
    });
    const bumpVersion = () => {
      setDataVersion((v) => v + 1);
      setProfile((prev) => {
        const latest = loadUserProfile();
        return latest.name !== prev.name || latest.imageDataUrl !== prev.imageDataUrl
          ? latest
          : prev;
      });
    };
    window.addEventListener('vyrent:vault-changed', bumpVersion);
    window.addEventListener('storage', bumpVersion);
    return () => {
      window.removeEventListener('vyrent:vault-changed', bumpVersion);
      window.removeEventListener('storage', bumpVersion);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('memo') === '1') {
      setQuickMemoLaunch(true);
      setScreen('notes');
      return;
    }
    const sharedParam = params.get('url') ?? params.get('text');
    if (sharedParam && sharedParam.trim()) {
      const { url, titleHint } = extractShareTextAndUrl(sharedParam);
      setSharedUrl(url ?? sharedParam.trim());
      setSharedTitle(params.get('title')?.trim() || titleHint || null);
      setShareSheetOpen(true);
    }
  }, []);

  const searchResults = useMemo(() => {
    if (!homeQuery.trim()) return [];
    // Refresh from localStorage whenever Home is active or vault data changes
    void screen;
    void dataVersion;
    const { people, files } = loadPeopleData();
    const wantToBuy = loadLinkItems(WANT_TO_BUY_KEY);
    const websites = loadLinkItems(WEBSITE_KEY);
    const notes = loadNotes();
    return searchAllVault(homeQuery, people, files, wantToBuy, websites, notes);
  }, [homeQuery, screen, dataVersion]);

  const handleSaveProfile = (next: UserProfile) => {
    setProfile(next);
    saveUserProfile(next);
  };

  const navigateTo = (next: AppScreen) => {
    setPrevScreen(screen);
    setScreen(next);
  };

  const handleOpenDestination = (
    destination: 'People' | 'Notes' | 'Want to Buy' | 'Website',
    url: string | null = null,
    title: string | null = null
  ) => {
    setShareSheetOpen(false);
    setSharedUrl(url);
    setSharedTitle(title);
    setSelectedPersonId(null);

    if (destination === 'People') {
      navigateTo('people');
      return;
    }
    if (destination === 'Want to Buy') {
      navigateTo('want-to-buy');
      return;
    }
    if (destination === 'Website') {
      navigateTo('website');
      return;
    }
    setSelectedNoteId(null);
    navigateTo('notes');
  };

  const handleSearchResultClick = (item: GlobalSearchResult) => {
    triggerHaptic('selection', true);
    setSearchFocused(false);
    setSharedUrl(null);
    setSharedTitle(null);
    if (item.section === 'people') {
      setSelectedPersonId(item.personId ?? null);
      setSelectedNoteId(null);
      navigateTo('people');
      return;
    }
    if (item.section === 'notes') {
      setSelectedPersonId(null);
      setSelectedNoteId(item.noteId ?? null);
      navigateTo('notes');
      return;
    }
    setSelectedPersonId(null);
    setSelectedNoteId(null);
    if (item.section === 'want-to-buy') {
      navigateTo('want-to-buy');
      return;
    }
    navigateTo('website');
  };

  const clearShareAndGoHome = () => {
    setSharedUrl(null);
    setSharedTitle(null);
    setSelectedPersonId(null);
    setSelectedNoteId(null);
    setDataVersion((v) => v + 1);
    setScreen('home');
  };

  if (security.pinEnabled && isLocked) {
    return (
      <>
        <LockScreen
          config={security}
          onConfigChange={handleSecurityChange}
          onUnlock={handleUnlock}
        />
        <Toast message={toastMessage} />
      </>
    );
  }

  const showSearchResults = homeQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-black text-white">
      {screen === 'home' && (
        <div className="min-h-screen bg-black flex flex-col">
          <main className="flex-1 w-full max-w-lg mx-auto px-[18px] pt-4 pb-28">
            {/* Search Pill & Profile Avatar */}
            <div
              className={`h-[54px] pl-4 pr-2 rounded-full bg-[#121212] border transition-colors flex items-center justify-between gap-2 ${
                searchFocused ? 'border-[#3A3A3C]' : 'border-transparent'
              }`}
            >
              <div className="flex-1 min-w-0 flex items-center gap-2.5">
                <Search className="w-[18px] h-[18px] text-[#8E8E93] shrink-0" />
                <input
                  type="search"
                  value={homeQuery}
                  onChange={(e) => setHomeQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  placeholder="Search"
                  aria-label="Search vault"
                  className="w-full bg-transparent text-base text-white placeholder-[#8E8E93] outline-none min-w-0 [&::-webkit-search-cancel-button]:hidden"
                />
                {homeQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setHomeQuery('');
                      triggerHaptic('selection', true);
                    }}
                    aria-label="Clear search"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-[#1E1E1E] transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {security.pinEnabled && (
                  <button
                    type="button"
                    onClick={handleLockNow}
                    aria-label="Lock vault"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-[#1E1E1E] transition-colors cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo('profile')}
                  aria-label="Open profile"
                  className="w-[38px] h-[38px] p-[2.5px] rounded-full border-[1.5px] border-white flex items-center justify-center cursor-pointer"
                >
                  <span className="w-full h-full rounded-full overflow-hidden bg-white block">
                    {profile.imageDataUrl && (
                      <img
                        src={profile.imageDataUrl}
                        alt={profile.name || 'Profile'}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </span>
                </button>
              </div>
            </div>

            {showSearchResults ? (
              <section className="mt-5" aria-label="Search results">
                <div className="flex items-center justify-between mb-3 px-1">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.6px] text-[#8E8E93]">
                    Results ({searchResults.length})
                  </h2>
                </div>
                {searchResults.length === 0 ? (
                  <div className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] px-5 py-10 text-center">
                    <p className="text-[15px] font-medium text-white">
                      No matches found
                    </p>
                    <p className="text-[13px] text-[#8E8E93] mt-1">
                      Try searching for a person, product, link, or category.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {searchResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSearchResultClick(item)}
                        className="w-full bg-[#0E0E0E] border border-[#242424] hover:bg-[#161616] rounded-[16px] px-4 py-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
                      >
                        <TabIcon
                          name={item.section}
                          className="w-7 h-7 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-[15px] font-semibold text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[12.5px] text-[#8E8E93] truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#6E6E73] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
                {/* Header */}
                <div className="mt-7">
                  <h1 className="text-[28px] font-extrabold tracking-[0.4px] leading-[1.15] text-white">
                    START ADDING
                  </h1>
                  <p className="text-[14.5px] text-[#8E8E93] mt-1.5">
                    Everything stays on your device.
                  </p>
                </div>

                {/* Category Grid */}
                <div className="grid grid-cols-2 gap-3 mt-6">
                  {CATEGORIES.map(({ title, subtitle, iconName, enabled }) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        if (enabled) {
                          handleOpenDestination(title);
                        } else {
                          showToast(`${title} tab coming soon`);
                        }
                      }}
                      className={`h-[126px] px-4 py-4 rounded-[18px] bg-[#0E0E0E] border border-[#242424] flex flex-col justify-center items-start text-left transition-colors ${
                        enabled
                          ? 'hover:bg-[#161616] cursor-pointer'
                          : 'opacity-80 hover:bg-[#121212] cursor-pointer'
                      }`}
                    >
                      {iconName && (
                        <TabIcon name={iconName} className="w-9 h-9 mb-2.5" />
                      )}
                      <span className="text-base font-semibold text-white leading-[1.2] truncate w-full">
                        {title}
                      </span>
                      <span className="text-[11.8px] text-[#8E8E93] mt-1 leading-[1.3] truncate w-full">
                        {subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </main>

          {/* Center Floating Action Button */}
          <button
            type="button"
            onClick={() => {
              setSharedUrl(null);
              setSharedTitle(null);
              setShareSheetOpen(true);
            }}
            aria-label="Add item"
            className="fixed bottom-7 left-1/2 -translate-x-1/2 z-30 w-16 h-16 rounded-full bg-[#F2F2F2] text-black flex items-center justify-center shadow-lg hover:bg-white transition-colors cursor-pointer"
          >
            <Plus className="w-[30px] h-[30px]" strokeWidth={2.2} />
          </button>

          <ShareDestinationSheet
            key={shareSheetOpen ? `share-${sharedUrl ?? ''}` : 'share-closed'}
            open={shareSheetOpen}
            initialUrl={sharedUrl}
            initialTitle={sharedTitle}
            onClose={() => setShareSheetOpen(false)}
            onSelectDestination={(dest, url, title) =>
              handleOpenDestination(dest, url, title)
            }
          />
        </div>
      )}

      {screen === 'want-to-buy' && (
        <LinkVaultScreen
          config={WANT_TO_BUY_CONFIG}
          initialSharedUrl={sharedUrl}
          initialSharedTitle={sharedTitle}
          onBack={clearShareAndGoHome}
          onToast={showToast}
        />
      )}

      {screen === 'website' && (
        <LinkVaultScreen
          config={WEBSITE_CONFIG}
          initialSharedUrl={sharedUrl}
          initialSharedTitle={sharedTitle}
          onBack={clearShareAndGoHome}
          onToast={showToast}
        />
      )}

      {screen === 'people' && (
        <PeopleAppScreen
          initialSharedUrl={sharedUrl}
          initialPersonId={selectedPersonId}
          onBackToVault={clearShareAndGoHome}
          onOpenAbout={() => navigateTo('about')}
          onToast={showToast}
        />
      )}

      {screen === 'notes' && (
        <NotesScreen
          initialSharedUrl={sharedUrl}
          initialSharedTitle={sharedTitle}
          initialNoteId={selectedNoteId}
          initialQuickMemo={quickMemoLaunch}
          onQuickMemoHandled={() => setQuickMemoLaunch(false)}
          onBack={clearShareAndGoHome}
          onToast={showToast}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          profile={profile}
          lockEnabled={security.pinEnabled}
          onSaveProfile={handleSaveProfile}
          onBackupImported={() => setDataVersion((v) => v + 1)}
          onBack={() => setScreen('home')}
          onOpenSecurity={() => setScreen('security')}
          onOpenAbout={() => navigateTo('about')}
          onToast={showToast}
        />
      )}

      {screen === 'security' && (
        <SecurityScreen
          config={security}
          onConfigChange={handleSecurityChange}
          onLockNow={handleLockNow}
          onBack={() => setScreen('profile')}
          onToast={showToast}
        />
      )}

      {screen === 'about' && (
        <AboutScreen
          onBack={() =>
            setScreen(prevScreen === 'about' ? 'home' : prevScreen)
          }
        />
      )}

      <Toast message={toastMessage} />
    </div>
  );
}

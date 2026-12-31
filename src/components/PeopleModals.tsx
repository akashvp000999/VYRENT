import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {
  CustomFieldEntry,
  MediaFileItem,
  PersonCategory,
  PersonInfoEntry,
  PersonProfile,
} from '../types/vault';
import { createId, formatFileSize } from '../utils/linkParser';
import { triggerHaptic } from '../utils/haptics';
import { loadCompatibleImage } from '../utils/imageLoader';
import {
  clearPersonDraft,
  loadPersonDraft,
  loadPersonDraftAvatar,
  savePersonDraft,
} from '../utils/persistence';
import { isSafeHttpUrl } from '../utils/security';

interface AddPersonSheetProps {
  open: boolean;
  existing: PersonProfile | null;
  categories?: PersonCategory[];
  onCreateCategory?: (name: string) => PersonCategory;
  onAutoSave?: (person: PersonProfile) => void;
  onClose: () => void;
  onSave: (person: PersonProfile) => void;
}

const RELATION_SUGGESTIONS = [
  'Best Friend',
  'Friend',
  'Brother',
  'Sister',
  'Parent',
  'Colleague',
  'Mentor',
  'Classmate',
];

export function AddPersonSheet({
  open,
  existing,
  categories = [],
  onCreateCategory,
  onAutoSave,
  onClose,
  onSave,
}: AddPersonSheetProps) {
  const savedDraft = !existing && open ? loadPersonDraft() : null;

  const [name, setName] = useState(existing?.name ?? savedDraft?.name ?? '');
  const [role, setRole] = useState(existing?.role ?? savedDraft?.role ?? '');
  const [location, setLocation] = useState(
    existing?.location ?? savedDraft?.location ?? ''
  );
  const [phone, setPhone] = useState(existing?.phone ?? savedDraft?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(
    existing?.whatsapp ?? savedDraft?.whatsapp ?? existing?.phone ?? ''
  );
  const [whatsappTouched, setWhatsappTouched] = useState(
    existing
      ? Boolean(existing.whatsapp && existing.whatsapp !== existing.phone)
      : Boolean(savedDraft?.whatsappTouched)
  );
  const [instagram, setInstagram] = useState(
    existing?.instagram ?? savedDraft?.instagram ?? ''
  );
  const [email, setEmail] = useState(existing?.email ?? savedDraft?.email ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(
    existing?.dateOfBirth ?? savedDraft?.dateOfBirth ?? ''
  );
  const [school, setSchool] = useState(
    existing?.school ?? savedDraft?.school ?? ''
  );
  const [college, setCollege] = useState(
    existing?.college ?? savedDraft?.college ?? ''
  );
  const [relationWithMe, setRelationWithMe] = useState(
    existing?.relationWithMe ?? savedDraft?.relationWithMe ?? ''
  );
  const [categoryId, setCategoryId] = useState(
    existing?.categoryId ?? savedDraft?.categoryId ?? ''
  );
  const [addingCustomCat, setAddingCustomCat] = useState(false);
  const [customCatName, setCustomCatName] = useState('');
  const [notes, setNotes] = useState(existing?.notes ?? savedDraft?.notes ?? '');
  const [upcomingDate, setUpcomingDate] = useState(
    existing?.upcomingDate ?? savedDraft?.upcomingDate ?? ''
  );
  const [isFavourite, setIsFavourite] = useState(
    existing?.isFavourite ?? savedDraft?.isFavourite ?? false
  );
  const [avatarBase64, setAvatarBase64] = useState<string | null>(
    existing?.avatarBase64 ?? savedDraft?.avatarBase64 ?? null
  );
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState('');
  const [autoSavedLabel, setAutoSavedLabel] = useState(
    savedDraft && !existing ? 'Draft restored' : ''
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const hydratedDraftAvatarRef = useRef(false);
  const didMountRef = useRef(false);

  // Hydrate oversized draft avatar from IndexedDB when reopening Add Person
  useEffect(() => {
    if (!open || existing || hydratedDraftAvatarRef.current) return;
    hydratedDraftAvatarRef.current = true;
    if (!avatarBase64) {
      void loadPersonDraftAvatar().then((stored) => {
        if (stored) {
          setAvatarBase64(stored);
          setAutoSavedLabel('Draft restored');
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing]);

  // Auto-save EVERY change immediately:
  // - For existing person: writes directly to storage + IndexedDB (no need to tap Save)
  // - For new person: writes draft text to localStorage and draft DP to IndexedDB
  useEffect(() => {
    if (!open) return;
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    if (existing) {
      if (!onAutoSave) return;
      const trimmedName = name.trim() || existing.name;
      const cleanPhone = phone.trim();
      const cleanWhatsapp = whatsapp.trim() || cleanPhone;
      onAutoSave({
        ...existing,
        name: trimmedName,
        role: role.trim(),
        location: location.trim(),
        phone: cleanPhone || undefined,
        instagram: instagram.trim() || undefined,
        whatsapp: cleanWhatsapp || undefined,
        email: email.trim() || undefined,
        dateOfBirth: dateOfBirth.trim() || undefined,
        school: school.trim() || undefined,
        college: college.trim() || undefined,
        relationWithMe: relationWithMe.trim() || undefined,
        notes: notes.trim() || undefined,
        categoryId: categoryId || null,
        upcomingDate: upcomingDate.trim() || null,
        isFavourite,
        avatarBase64,
        updatedAt: new Date().toISOString(),
        isDeleted: false,
      });
      setAutoSavedLabel('Auto-saved');
      return;
    }

    savePersonDraft({
      name,
      role,
      location,
      phone,
      whatsapp,
      instagram,
      email,
      dateOfBirth,
      upcomingDate,
      school,
      college,
      relationWithMe,
      categoryId,
      notes,
      isFavourite,
      avatarBase64,
      whatsappTouched,
    });
    if (name || phone || location || school || college || relationWithMe || notes || avatarBase64) {
      setAutoSavedLabel('Auto-saved');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    existing?.id,
    name,
    role,
    location,
    phone,
    whatsapp,
    instagram,
    email,
    dateOfBirth,
    upcomingDate,
    school,
    college,
    relationWithMe,
    categoryId,
    notes,
    isFavourite,
    avatarBase64,
    whatsappTouched,
  ]);

  if (!open) return null;

  const handlePhoneChange = (value: string) => {
    setPhone(value);
    if (!whatsappTouched) {
      setWhatsapp(value);
    }
  };

  const handlePastePhone = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        setPhone(text);
        if (!whatsappTouched) setWhatsapp(text);
      }
    } catch {
      // Clipboard blocked in embedded view; user can paste directly in input
    }
  };

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    const loaded = await loadCompatibleImage(file);
    if (!loaded.ok || !loaded.dataUrl) {
      setImageError(loaded.error || 'Could not load this image');
      triggerHaptic('error', true);
      return;
    }
    setAvatarBase64(loaded.dataUrl);
    triggerHaptic('success', true);
  };

  const handleCreateInlineCategory = () => {
    const trimmed = customCatName.trim();
    if (!trimmed || !onCreateCategory) return;
    const created = onCreateCategory(trimmed);
    setCategoryId(created.id);
    setCustomCatName('');
    setAddingCustomCat(false);
  };

  const handleCancel = () => {
    if (!existing) clearPersonDraft();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a name');
      return;
    }
    let resolvedCategoryId = categoryId || null;
    if (addingCustomCat && customCatName.trim() && onCreateCategory) {
      const created = onCreateCategory(customCatName.trim());
      resolvedCategoryId = created.id;
    }
    const cleanPhone = phone.trim();
    const cleanWhatsapp = whatsapp.trim() || cleanPhone;
    const now = new Date().toISOString();
    onSave({
      id: existing?.id ?? createId(),
      name: trimmedName,
      role: role.trim(),
      location: location.trim(),
      phone: cleanPhone || undefined,
      instagram: instagram.trim() || undefined,
      whatsapp: cleanWhatsapp || undefined,
      email: email.trim() || undefined,
      dateOfBirth: dateOfBirth.trim() || undefined,
      school: school.trim() || undefined,
      college: college.trim() || undefined,
      relationWithMe: relationWithMe.trim() || undefined,
      notes: notes.trim() || undefined,
      categoryId: resolvedCategoryId,
      upcomingDate: upcomingDate.trim() || null,
      isFavourite,
      avatarBase64,
      updatedAt: now,
      customFields: existing?.customFields ?? [],
      entries: existing?.entries ?? [],
      isDeleted: false,
      isSelf: existing?.isSelf,
    });
    if (!existing) clearPersonDraft();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-person-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
        <div className="flex items-center justify-between mb-4">
          <h2 id="add-person-title" className="text-lg font-bold text-white">
            {existing ? (existing.isSelf ? 'Edit Your Profile' : 'Edit Person') : 'Add Person'}
          </h2>
          {autoSavedLabel && (
            <span className="text-[11px] text-[#8E8E93]">{autoSavedLabel}</span>
          )}
        </div>

        <div className="flex flex-col items-center mb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Choose person photo"
              className="relative w-20 h-20 rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
            >
              <span className="w-20 h-20 rounded-full overflow-hidden flex items-center justify-center">
                {avatarBase64 ? (
                  <img
                    src={avatarBase64}
                    alt="Person avatar"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-8 h-8 text-[#8E8E93]" />
                )}
              </span>
              <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white text-black flex items-center justify-center">
                <Camera className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsFavourite((v) => !v);
                triggerHaptic('selection', true);
              }}
              aria-label={isFavourite ? 'Remove from favourites' : 'Mark as favourite'}
              title={isFavourite ? 'Favourited' : 'Mark as favourite'}
              className="p-2.5 rounded-full bg-[#1A1A1A] border border-[#2C2C2E] hover:border-white transition-colors cursor-pointer"
            >
              <Star
                className={`w-5 h-5 ${
                  isFavourite ? 'text-amber-400 fill-amber-400' : 'text-[#8E8E93]'
                }`}
              />
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatar}
          />
          {imageError && (
            <p className="mt-1.5 text-xs text-[#FF453A]">{imageError}</p>
          )}
          {avatarBase64 && (
            <button
              type="button"
              onClick={() => setAvatarBase64(null)}
              className="mt-1.5 text-xs text-[#8E8E93] hover:text-white cursor-pointer"
            >
              Remove photo
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="person-name" className="sr-only">
              Name
            </label>
            <input
              id="person-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Name"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-[15px] text-white placeholder-[#6E6E73] outline-none"
            />
            {error && (
              <p className="text-xs text-[#FF453A] mt-1 px-1">{error}</p>
            )}
          </div>

          {/* Phone & auto-mirrored WhatsApp */}
          <div className="space-y-2.5">
            <div className="relative flex items-center">
              <input
                id="person-phone"
                type="tel"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="Phone number (auto-fills WhatsApp)"
                aria-label="Phone number"
                className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] pl-3.5 pr-11 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
              />
              <button
                type="button"
                onClick={handlePastePhone}
                aria-label="Paste phone number"
                className="absolute right-2 p-2 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="person-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => {
                  setWhatsappTouched(true);
                  setWhatsapp(e.target.value);
                }}
                placeholder="WhatsApp number"
                aria-label="WhatsApp"
                className="flex-1 bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
              />
              {phone.trim() && whatsapp.trim() !== phone.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setWhatsapp(phone);
                    setWhatsappTouched(false);
                  }}
                  className="px-3 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] hover:border-white text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  Use phone
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              id="person-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              aria-label="Location"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
            <input
              id="person-role"
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Occupation / role"
              aria-label="Occupation or role"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              id="person-school"
              type="text"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="School"
              aria-label="School"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
            <input
              id="person-college"
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="College"
              aria-label="College"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div className="space-y-2">
            <input
              id="person-relation-me"
              type="text"
              value={relationWithMe}
              onChange={(e) => setRelationWithMe(e.target.value)}
              placeholder="Relation with me (e.g. Friend, Brother, Mentor)"
              aria-label="Relation with me"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {RELATION_SUGGESTIONS.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => setRelationWithMe(rel)}
                  className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
                    relationWithMe === rel
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#171717] text-[#C7C7CC] border-[#262626] hover:border-[#444]'
                  }`}
                >
                  {rel}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              id="person-dob"
              type="text"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              placeholder="Date of Birth"
              aria-label="Date of birth"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14px] text-white placeholder-[#6E6E73] outline-none"
            />
            <input
              id="person-date"
              type="text"
              value={upcomingDate}
              onChange={(e) => setUpcomingDate(e.target.value)}
              placeholder="Upcoming date"
              aria-label="Upcoming date"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div className="space-y-3">
            <input
              id="person-instagram"
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="Instagram (@handle or URL)"
              aria-label="Instagram"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
            <input
              id="person-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional)"
              aria-label="Email"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-label="Category"
                className="flex-1 bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-3 text-[14px] text-white outline-none"
              >
                <option value="">No category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {onCreateCategory && (
                <button
                  type="button"
                  onClick={() => setAddingCustomCat((v) => !v)}
                  className="px-3.5 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] hover:border-white text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                >
                  + Custom
                </button>
              )}
            </div>
            {addingCustomCat && onCreateCategory && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customCatName}
                  onChange={(e) => setCustomCatName(e.target.value)}
                  placeholder="New category name"
                  aria-label="New custom category name"
                  className="flex-1 bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-3.5 py-2.5 text-[14px] text-white placeholder-[#6E6E73] outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateInlineCategory}
                  className="px-3.5 py-2.5 rounded-[14px] bg-white text-black text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          <textarea
            id="person-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            aria-label="Notes"
            rows={2}
            className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-[14.5px] text-white placeholder-[#6E6E73] outline-none resize-none"
          />
        </div>

        <div className="mt-5 flex gap-3">
          {existing ? (
            <button
              type="submit"
              className="w-full py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] cursor-pointer"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCancel}
                className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium hover:bg-[#242424] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] cursor-pointer"
              >
                Save
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

interface AddInfoSheetProps {
  open: boolean;
  people: PersonProfile[];
  initialPersonId?: string;
  prefillLink?: string | null;
  onClose: () => void;
  onSave: (personId: string, entry: PersonInfoEntry) => void;
}

export function AddInfoSheet({
  open,
  people,
  initialPersonId,
  prefillLink,
  onClose,
  onSave,
}: AddInfoSheetProps) {
  const [personId, setPersonId] = useState(
    initialPersonId || people[0]?.id || ''
  );
  const [type, setType] = useState<'note' | 'link'>(
    prefillLink ? 'link' : 'note'
  );
  const [title, setTitle] = useState('');
  const [content, setContent] = useState(prefillLink ?? '');

  if (!open || people.length === 0) return null;

  const selectedId = people.some((p) => p.id === personId)
    ? personId
    : people[0].id;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onSave(selectedId, {
      id: createId(),
      title: title.trim(),
      content: content.trim(),
      type,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-info-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
      >
        <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
        <h2 id="add-info-title" className="text-lg font-bold text-white mb-4">
          Add Information
        </h2>

        <div className="space-y-3">
          <div>
            <label htmlFor="info-person-select" className="sr-only">
              Select person
            </label>
            <select
              id="info-person-select"
              value={selectedId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white outline-none"
            >
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('note')}
              className={`py-2.5 rounded-xl text-sm font-medium border cursor-pointer ${
                type === 'note'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1A] text-[#D1D1D6] border-[#2C2C2E]'
              }`}
            >
              Note
            </button>
            <button
              type="button"
              onClick={() => setType('link')}
              className={`py-2.5 rounded-xl text-sm font-medium border cursor-pointer ${
                type === 'link'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1A] text-[#D1D1D6] border-[#2C2C2E]'
              }`}
            >
              Link
            </button>
          </div>

          <div>
            <label htmlFor="info-title-input" className="sr-only">
              Title (optional)
            </label>
            <input
              id="info-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional)"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div>
            <label htmlFor="info-content-input" className="sr-only">
              {type === 'link' ? 'Paste URL' : 'Write note'}
            </label>
            <textarea
              id="info-content-input"
              rows={type === 'note' ? 3 : 2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={type === 'link' ? 'Paste URL' : 'Write note'}
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white placeholder-[#6E6E73] outline-none resize-none"
            />
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium hover:bg-[#242424] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

interface AddCustomFieldSheetProps {
  open: boolean;
  people: PersonProfile[];
  initialPersonId?: string;
  onClose: () => void;
  onSave: (personId: string, field: CustomFieldEntry) => void;
}

export function AddCustomFieldSheet({
  open,
  people,
  initialPersonId,
  onClose,
  onSave,
}: AddCustomFieldSheetProps) {
  const [personId, setPersonId] = useState(
    initialPersonId || people[0]?.id || ''
  );
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');

  if (!open || people.length === 0) return null;

  const selectedId = people.some((p) => p.id === personId)
    ? personId
    : people[0].id;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !value.trim()) return;
    onSave(selectedId, { label: label.trim(), value: value.trim() });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-field-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
      >
        <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
        <h2 id="add-field-title" className="text-lg font-bold text-white mb-4">
          Custom Field
        </h2>

        <div className="space-y-3">
          <div>
            <label htmlFor="field-person-select" className="sr-only">
              Select person
            </label>
            <select
              id="field-person-select"
              value={selectedId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white outline-none"
            >
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="field-name-input" className="sr-only">
              Field name
            </label>
            <input
              id="field-name-input"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Field name (e.g. Phone, Instagram)"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>

          <div>
            <label htmlFor="field-value-input" className="sr-only">
              Field value
            </label>
            <input
              id="field-value-input"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Value"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3.5 text-[15px] text-white placeholder-[#6E6E73] outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium hover:bg-[#242424] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

interface PersonDetailScreenProps {
  person: PersonProfile;
  files: MediaFileItem[];
  onBack: () => void;
  onToggleFavourite: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddInfo: () => void;
  onAddField: () => void;
  onAddFile: () => void;
  onDeleteEntry: (entryId: string) => void;
  onDeleteField: (index: number) => void;
  onDeleteFile: (fileId: string) => void;
  onToast: (message: string) => void;
}

export function PersonDetailScreen({
  person,
  files,
  onBack,
  onToggleFavourite,
  onEdit,
  onDelete,
  onAddInfo,
  onAddField,
  onAddFile,
  onDeleteEntry,
  onDeleteField,
  onDeleteFile,
  onToast,
}: PersonDetailScreenProps) {
  const attachedFiles = files.filter(
    (f) => !f.isDeleted && f.personId === person.id
  );

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Copied to clipboard');
    } catch {
      onToast('Could not copy');
    }
  };

  return (
    <div className="min-h-screen bg-black text-white pb-12">
      <div className="max-w-2xl mx-auto px-4">
        <header className="h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to people"
            className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleFavourite}
              aria-label={
                person.isFavourite
                  ? 'Remove from favourites'
                  : 'Add to favourites'
              }
              className="p-2 rounded-full hover:bg-[#1A1A1A] cursor-pointer"
            >
              <Star
                className={`w-5 h-5 ${
                  person.isFavourite
                    ? 'text-white fill-white'
                    : 'text-[#8E8E93]'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${person.name}`}
              className="p-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
            >
              <Pencil className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${person.name}`}
              className="p-2 rounded-full text-[#FF453A] hover:bg-[#1A1A1A] cursor-pointer"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </header>

        <section className="bg-[#0E0E0E] border border-[#242424] rounded-[22px] p-5 mt-1">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center border border-[#2E2E2E]">
              {person.avatarBase64 ? (
                <img
                  src={person.avatarBase64}
                  alt={person.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-[#8E8E93]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold text-white truncate">
                {person.name}
              </h1>
              {person.role && (
                <p className="text-sm text-[#D1D1D6] mt-0.5 truncate">
                  {person.role}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-[#8E8E93]">
                {person.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {person.location}
                  </span>
                )}
                {person.upcomingDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {person.upcomingDate}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onAddInfo}
              className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] hover:bg-[#242424] text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Info
            </button>
            <button
              type="button"
              onClick={onAddField}
              className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] hover:bg-[#242424] text-xs font-medium text-white cursor-pointer"
            >
              <ListChecks className="w-4 h-4" />
              Add Field
            </button>
            <button
              type="button"
              onClick={onAddFile}
              className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] hover:bg-[#242424] text-xs font-medium text-white cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Add File
            </button>
          </div>
        </section>

        {/* Custom Fields */}
        <section className="mt-5">
          <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider mb-2.5 px-1">
            Custom Fields
          </h2>
          {person.customFields.length === 0 ? (
            <div className="bg-[#0E0E0E] border border-[#242424] rounded-2xl p-4 text-sm text-[#8E8E93]">
              No custom fields yet.
            </div>
          ) : (
            <div className="bg-[#0E0E0E] border border-[#242424] rounded-2xl overflow-hidden divide-y divide-[#1E1E1E]">
              {person.customFields.map((field, index) => (
                <div
                  key={`${field.label}-${index}`}
                  className="flex items-center gap-3 px-4 py-3.5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-[#8E8E93]">{field.label}</div>
                    <div className="text-[15px] text-white font-medium break-words">
                      {field.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(field.value)}
                    aria-label={`Copy ${field.label}`}
                    className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteField(index)}
                    aria-label={`Delete field ${field.label}`}
                    className="p-1.5 rounded-lg text-[#8E8E93] hover:text-[#FF453A] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notes & Links */}
        <section className="mt-5">
          <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider mb-2.5 px-1">
            Notes & Links
          </h2>
          {person.entries.length === 0 ? (
            <div className="bg-[#0E0E0E] border border-[#242424] rounded-2xl p-4 text-sm text-[#8E8E93]">
              No notes or links yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {person.entries.map((entry) => {
                const isLink = entry.type === 'link';
                const candidateHref = isLink
                  ? entry.content.includes('://')
                    ? entry.content
                    : `https://${entry.content}`
                  : undefined;
                const href =
                  candidateHref && isSafeHttpUrl(candidateHref)
                    ? candidateHref
                    : undefined;
                return (
                  <div
                    key={entry.id}
                    className="bg-[#0E0E0E] border border-[#242424] rounded-2xl p-4 flex items-start gap-3"
                  >
                    <span className="mt-0.5 text-white shrink-0">
                      {isLink ? (
                        <Link2 className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      {entry.title && (
                        <div className="text-[15px] font-semibold text-white">
                          {entry.title}
                        </div>
                      )}
                      <p className="text-sm text-[#D1D1D6] break-all mt-0.5">
                        {entry.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isLink && href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${entry.title || entry.content}`}
                          className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(entry.content)}
                        aria-label={`Copy ${entry.title || 'entry'}`}
                        className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete ${entry.title || 'entry'}`}
                        className="p-1.5 rounded-lg text-[#8E8E93] hover:text-[#FF453A] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Attached Files */}
        <section className="mt-5">
          <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider mb-2.5 px-1">
            Files
          </h2>
          {attachedFiles.length === 0 ? (
            <div className="bg-[#0E0E0E] border border-[#242424] rounded-2xl p-4 text-sm text-[#8E8E93]">
              No files attached yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {attachedFiles.map((file) => (
                <div
                  key={file.id}
                  className="bg-[#0E0E0E] border border-[#242424] rounded-2xl p-3.5 flex items-center gap-3"
                >
                  {file.previewBase64 ? (
                    <img
                      src={file.previewBase64}
                      alt={file.name}
                      className="w-10 h-10 rounded-lg object-cover border border-[#2C2C2E] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-[#1A1A1A] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-white" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-white truncate">
                      {file.name}
                    </div>
                    <div className="text-xs text-[#8E8E93]">
                      {formatFileSize(file.sizeBytes)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteFile(file.id)}
                    aria-label={`Delete file ${file.name}`}
                    className="p-1.5 rounded-lg text-[#8E8E93] hover:text-[#FF453A] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Calendar,
  Download,
  ExternalLink,
  FileAudio,
  FilePlus2,
  FileText,
  GraduationCap,
  Heart,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  MediaFileItem,
  PersonCategory,
  PersonProfile,
  RelationshipLink,
} from '../../types/vault';
import {
  downloadDataUrl,
  getFileBlob,
  openFileWithSystemApp,
} from '../../utils/fileStore';
import { formatFileSize } from '../../utils/linkParser';
import {
  buildInstagramHref,
  buildTelHref,
  buildWhatsAppHref,
  getConnectionsForPerson,
  getInitials,
  openInstagramDirect,
  resolveInstagramValue,
} from '../../utils/peopleExtras';
import { triggerHaptic } from '../../utils/haptics';
import { isSafeHttpUrl } from '../../utils/security';

interface PersonDetailViewProps {
  person: PersonProfile;
  allPeople: PersonProfile[];
  files: MediaFileItem[];
  relations: RelationshipLink[];
  categories: PersonCategory[];
  onBack: () => void;
  onEdit: () => void;
  onToggleFavourite: () => void;
  onDelete: () => void;
  onAddInfo: () => void;
  onAddField: () => void;
  onDeleteField: (index: number) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddFile: () => void;
  onDeleteFile: (fileId: string) => void;
  onOpenRelationships: () => void;
  onAddRelation?: (targetId: string, label: string) => void;
  onRemoveRelation?: (relationId: string) => void;
  onQuickUpdateContact?: (
    patch: Partial<Pick<PersonProfile, 'phone' | 'instagram' | 'whatsapp'>>
  ) => void;
  onSelectPerson: (personId: string) => void;
  onToast: (message: string) => void;
}

type DetailTab = 'overview' | 'details' | 'files' | 'relations' | 'more';

export function PersonDetailView({
  person,
  allPeople,
  files,
  relations,
  categories,
  onBack,
  onEdit,
  onToggleFavourite,
  onDelete,
  onAddInfo,
  onAddField,
  onDeleteField,
  onDeleteEntry,
  onAddFile,
  onDeleteFile,
  onOpenRelationships,
  onAddRelation,
  onRemoveRelation,
  onQuickUpdateContact,
  onSelectPerson,
  onToast,
}: PersonDetailViewProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [relTargetId, setRelTargetId] = useState('');
  const [relLabel, setRelLabel] = useState('Friend');
  const [quickField, setQuickField] = useState<'phone' | 'instagram' | 'whatsapp' | null>(null);
  const [quickValue, setQuickValue] = useState('');

  const openQuickEdit = (field: 'phone' | 'instagram' | 'whatsapp') => {
    triggerHaptic('selection', true);
    setQuickField(field);
    setQuickValue(
      field === 'phone'
        ? person.phone ?? ''
        : field === 'instagram'
        ? person.instagram ?? ''
        : person.whatsapp ?? person.phone ?? ''
    );
  };

  const handleSaveQuickField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickField) return;
    const trimmed = quickValue.trim();
    if (!trimmed) {
      onToast('Enter a value first');
      triggerHaptic('error', true);
      return;
    }
    if (onQuickUpdateContact) {
      if (quickField === 'phone') {
        onQuickUpdateContact({
          phone: trimmed,
          ...(person.whatsapp?.trim() ? {} : { whatsapp: trimmed }),
        });
      } else if (quickField === 'instagram') {
        onQuickUpdateContact({ instagram: trimmed });
      } else {
        onQuickUpdateContact({ whatsapp: trimmed });
      }
      triggerHaptic('success', true);
      onToast(
        quickField === 'instagram'
          ? 'Instagram saved'
          : quickField === 'whatsapp'
          ? 'WhatsApp saved'
          : 'Phone saved'
      );
      setQuickField(null);
    } else {
      setQuickField(null);
      onEdit();
    }
  };

  const activePeople = allPeople.filter((p) => !p.isDeleted);
  const activeIds = new Set(activePeople.map((p) => p.id));
  const connections = getConnectionsForPerson(person.id, relations, activeIds);
  const personFiles = files.filter((f) => !f.isDeleted && f.personId === person.id);
  const categoryName =
    categories.find((c) => c.id === person.categoryId)?.name ?? null;

  const telHref = buildTelHref(person.phone);
  const instagramHref = buildInstagramHref(person.instagram, person.customFields);
  const instagramDisplay = resolveInstagramValue(
    person.instagram,
    person.customFields
  );
  const whatsappHref = buildWhatsAppHref(person.whatsapp, person.phone);

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'details', label: 'Details' },
    { id: 'files', label: 'Files' },
    { id: 'relations', label: 'Relations' },
    { id: 'more', label: 'More' },
  ];

  const otherPeople = activePeople
    .filter((p) => p.id !== person.id)
    .sort((a, b) => (a.isSelf ? -1 : b.isSelf ? 1 : 0));
  const selectedRelTargetId =
    relTargetId && otherPeople.some((p) => p.id === relTargetId)
      ? relTargetId
      : otherPeople[0]?.id ?? '';

  const keyInfoRows = [
    { icon: Heart, label: 'Relation with me', value: person.relationWithMe },
    { icon: Calendar, label: 'Date of Birth', value: person.dateOfBirth },
    { icon: GraduationCap, label: 'School', value: person.school },
    { icon: BookOpen, label: 'College', value: person.college },
    { icon: Briefcase, label: 'Occupation', value: person.role },
    { icon: MapPin, label: 'Location', value: person.location },
    { icon: Calendar, label: 'Upcoming Date', value: person.upcomingDate },
    { icon: Phone, label: 'Phone', value: person.phone },
    { icon: Instagram, label: 'Instagram', value: instagramDisplay },
    { icon: MessageCircle, label: 'WhatsApp', value: person.whatsapp },
    { icon: Mail, label: 'Email', value: person.email },
  ].filter((row) => row.value && row.value.trim().length > 0);

  const handleOpenFile = async (file: MediaFileItem) => {
    const result = await openFileWithSystemApp(file);
    if (!result.ok) {
      onToast('No file content available to open');
      return;
    }
    triggerHaptic('selection', true);
  };

  const handleDownloadFile = async (file: MediaFileItem) => {
    const dataUrl =
      file.dataBase64 ?? (await getFileBlob(file.id)) ?? file.previewBase64;
    if (!dataUrl) {
      onToast('No file content available to download');
      return;
    }
    downloadDataUrl(dataUrl, file.name);
    onToast(`Downloading ${file.name}`);
  };

  return (
    <div className="min-h-screen bg-black text-white pb-24">
      <div className="max-w-3xl mx-auto px-4 pt-2">
        <header className="h-14 flex items-center gap-2 relative">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="flex-1 text-[19px] font-bold truncate">{person.name}</h1>
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit person"
            className="p-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
          >
            <Pencil className="w-[18px] h-[18px]" />
          </button>
          {!person.isSelf && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Person options"
                className="p-2 -mr-1 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-11 z-30 w-44 bg-[#141414] border border-[#2C2C2E] rounded-2xl shadow-xl overflow-hidden py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit();
                    }}
                    className="w-full px-4 py-2.5 text-sm text-left text-white hover:bg-[#1E1E1E] cursor-pointer"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="w-full px-4 py-2.5 text-sm text-left text-red-400 hover:bg-[#1E1E1E] cursor-pointer"
                  >
                    Move to Recycle Bin
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Hero Profile Card */}
        <section className="mt-2 bg-[#0E0E0E] border border-[#222222] rounded-[22px] p-5">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setPhotoPreviewOpen(true)}
                aria-label="Enlarge person photo"
                className="w-[82px] h-[82px] rounded-full bg-[#1C1C1E] border border-[#2C2C2E] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
              >
                {person.avatarBase64 ? (
                  <img
                    src={person.avatarBase64}
                    alt={person.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-[#C7C7CC]">
                    {getInitials(person.name)}
                  </span>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleFavourite}
              aria-label={person.isFavourite ? 'Remove from favourites' : 'Mark as favourite'}
              title={person.isFavourite ? 'Favourited' : 'Mark as favourite'}
              className="p-2 -ml-1 rounded-full hover:bg-[#1A1A1A] transition-colors shrink-0 cursor-pointer"
            >
              <Star
                className={`w-6 h-6 transition-transform duration-150 ${
                  person.isFavourite
                    ? 'fill-amber-400 text-amber-400 scale-110'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              />
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[22px] font-bold text-white truncate">
                  {person.name}
                </h2>
                {person.isSelf && (
                  <span className="text-[10px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-white text-black shrink-0">
                    You
                  </span>
                )}
              </div>
              {person.role && (
                <div className="flex items-center gap-1.5 text-[14px] text-[#8E8E93] mt-1">
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{person.role}</span>
                </div>
              )}
              {person.location && (
                <div className="flex items-center gap-1.5 text-[14px] text-[#8E8E93] mt-0.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{person.location}</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onAddInfo}
            className="w-full mt-5 h-11 rounded-xl bg-[#161616] border border-[#2C2C2E] hover:bg-[#1F1F1F] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Info
          </button>

          {/* Contact Actions: Call, Instagram, WhatsApp */}
          <div className="grid grid-cols-3 gap-2.5 mt-3.5">
            {telHref ? (
              <a
                href={telHref}
                aria-label="Call"
                className="h-12 rounded-xl bg-[#161616] border border-[#262626] hover:bg-[#222222] flex items-center justify-center gap-1.5 text-xs font-medium text-white"
              >
                <Phone className="w-[16px] h-[16px] shrink-0" />
                <span>Call</span>
              </a>
            ) : (
              <button
                type="button"
                aria-label="Add Phone"
                onClick={() => openQuickEdit('phone')}
                className="h-12 px-1.5 rounded-xl bg-[#111113] border border-dashed border-[#34343A] hover:border-white/50 hover:bg-[#19191E] flex items-center justify-center gap-1 text-[11px] font-medium text-[#9CA3AF] hover:text-white active:scale-95 transition cursor-pointer overflow-hidden"
              >
                <Phone className="w-[14px] h-[14px] shrink-0" />
                <span className="truncate">Call</span>
                <Plus className="w-2.5 h-2.5 opacity-70 shrink-0" />
              </button>
            )}

            {instagramHref ? (
              <button
                type="button"
                aria-label="Instagram"
                onClick={() => {
                  triggerHaptic('selection', true);
                  const launched = openInstagramDirect(
                    person.instagram,
                    person.customFields
                  );
                  if (!launched) {
                    onToast('Could not open Instagram link');
                  }
                }}
                className="h-12 px-1.5 rounded-xl bg-[#161616] border border-[#262626] hover:bg-[#222222] flex items-center justify-center gap-1 text-[11.5px] font-medium text-white cursor-pointer"
              >
                <Instagram className="w-[15px] h-[15px] shrink-0" />
                <span className="truncate">Instagram</span>
              </button>
            ) : (
              <button
                type="button"
                aria-label="Add Instagram"
                onClick={() => openQuickEdit('instagram')}
                className="h-12 px-1.5 rounded-xl bg-[#111113] border border-dashed border-[#34343A] hover:border-white/50 hover:bg-[#19191E] flex items-center justify-center gap-1 text-[11px] font-medium text-[#9CA3AF] hover:text-white active:scale-95 transition cursor-pointer overflow-hidden"
              >
                <Instagram className="w-[14px] h-[14px] shrink-0" />
                <span className="truncate">Instagram</span>
                <Plus className="w-2.5 h-2.5 opacity-70 shrink-0" />
              </button>
            )}

            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="h-12 px-1.5 rounded-xl bg-[#161616] border border-[#262626] hover:bg-[#222222] flex items-center justify-center gap-1 text-[11.5px] font-medium text-white"
              >
                <MessageCircle className="w-[15px] h-[15px] shrink-0" />
                <span className="truncate">WhatsApp</span>
              </a>
            ) : (
              <button
                type="button"
                aria-label="Add WhatsApp"
                onClick={() => openQuickEdit('whatsapp')}
                className="h-12 px-1.5 rounded-xl bg-[#111113] border border-dashed border-[#34343A] hover:border-white/50 hover:bg-[#19191E] flex items-center justify-center gap-1 text-[11px] font-medium text-[#9CA3AF] hover:text-white active:scale-95 transition cursor-pointer overflow-hidden"
              >
                <MessageCircle className="w-[14px] h-[14px] shrink-0" />
                <span className="truncate">WhatsApp</span>
                <Plus className="w-2.5 h-2.5 opacity-70 shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* Underline Tab Bar */}
        <div
          role="tablist"
          className="mt-5 flex items-center justify-between border-b border-[#1E1E1E] overflow-x-auto no-scrollbar"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-3 text-[13.5px] font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-white text-white'
                  : 'border-transparent text-[#8E8E93] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="mt-4 space-y-4">
          {tab === 'overview' && (
            <>
              <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[15.5px] font-semibold text-white">
                    Key Information
                  </h3>
                  <button
                    type="button"
                    onClick={onEdit}
                    aria-label="Edit key information"
                    className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                {keyInfoRows.length === 0 ? (
                  <p className="text-sm text-[#8E8E93]">
                    Tap edit to add occupation, location, birthday, or contact details.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {keyInfoRows.map(({ icon: Icon, label, value }) => (
                      <div
                        key={label}
                        className="flex items-center justify-between gap-3 text-[14px]"
                      >
                        <span className="flex items-center gap-2.5 text-[#8E8E93]">
                          <Icon className="w-4 h-4 shrink-0" />
                          {label}
                        </span>
                        <span className="text-white font-medium text-right truncate max-w-[55%]">
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[15.5px] font-semibold text-white">
                    Notes
                  </h3>
                  <button
                    type="button"
                    onClick={onEdit}
                    aria-label="Edit notes"
                    className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[14px] text-[#C7C7CC] leading-relaxed whitespace-pre-wrap">
                  {person.notes?.trim() || 'No notes yet.'}
                </p>
              </section>

              {person.entries.length > 0 && (
                <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4">
                  <h3 className="text-[15.5px] font-semibold text-white mb-3">
                    Additional Notes & Links
                  </h3>
                  <div className="space-y-2.5">
                    {person.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="bg-[#151515] border border-[#242424] rounded-xl p-3 flex items-start gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {entry.title || (entry.type === 'link' ? 'Link' : 'Note')}
                          </div>
                          {entry.type === 'link' && isSafeHttpUrl(entry.content) ? (
                            <a
                              href={entry.content}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-[#A1A1AA] hover:text-white flex items-center gap-1 mt-1 truncate"
                            >
                              <span className="truncate">{entry.content}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <p className="text-xs text-[#A1A1AA] mt-1 whitespace-pre-wrap">
                              {entry.content}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label="Delete note"
                          className="p-1.5 rounded-full text-[#8E8E93] hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'details' && (
            <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[15.5px] font-semibold text-white">
                  Custom Fields
                </h3>
                <button
                  type="button"
                  onClick={onAddField}
                  className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Field
                </button>
              </div>
              {person.customFields.length === 0 ? (
                <p className="text-sm text-[#8E8E93]">No custom fields added yet.</p>
              ) : (
                <div className="space-y-2">
                  {person.customFields.map((f, idx) => (
                    <div
                      key={`${f.label}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#151515] border border-[#242424]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#8E8E93]">{f.label}</div>
                        <div className="text-sm text-white font-medium truncate">
                          {f.value}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteField(idx)}
                        aria-label={`Delete ${f.label}`}
                        className="p-1.5 rounded-full text-[#8E8E93] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'files' && (
            <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[15.5px] font-semibold text-white">Files</h3>
                <button
                  type="button"
                  onClick={onAddFile}
                  className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Add File
                </button>
              </div>
              {personFiles.length === 0 ? (
                <p className="text-sm text-[#8E8E93]">
                  No files attached to {person.name} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {personFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#151515] border border-[#242424]"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenFile(file)}
                        aria-label={`Open ${file.name} with system app`}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                      >
                        {file.category === 'photo' && file.previewBase64 ? (
                          <img
                            src={file.previewBase64}
                            alt={file.name}
                            className="w-10 h-10 rounded-lg object-cover border border-[#2C2C2E] shrink-0"
                          />
                        ) : file.category === 'audio' ? (
                          <FileAudio className="w-5 h-5 text-white shrink-0" />
                        ) : (
                          <FileText className="w-5 h-5 text-white shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-white font-medium truncate">
                            {file.name}
                          </div>
                          <div className="text-xs text-[#8E8E93]">
                            {formatFileSize(file.sizeBytes)} · Tap to open
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenFile(file)}
                        aria-label={`Open ${file.name}`}
                        title="Open with system app"
                        className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadFile(file)}
                        aria-label={`Download ${file.name}`}
                        className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFile(file.id)}
                        aria-label={`Delete ${file.name}`}
                        className="p-1.5 rounded-full text-[#8E8E93] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'relations' && (
            <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15.5px] font-semibold text-white">
                  Relations
                </h3>
                <button
                  type="button"
                  onClick={onOpenRelationships}
                  className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold cursor-pointer"
                >
                  Open Graph
                </button>
              </div>

              {onAddRelation && otherPeople.length > 0 && (
                <div className="bg-[#151515] border border-[#242424] rounded-2xl p-3 space-y-2.5">
                  <div className="text-xs font-medium text-[#8E8E93]">
                    Connect with someone in the app
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Choose person to connect"
                      value={selectedRelTargetId}
                      onChange={(e) => setRelTargetId(e.target.value)}
                      className="bg-[#0E0E0E] border border-[#2C2C2E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      {otherPeople.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={relLabel}
                      onChange={(e) => setRelLabel(e.target.value)}
                      placeholder="Friend, Sibling..."
                      aria-label="Relationship label"
                      className="bg-[#0E0E0E] border border-[#2C2C2E] focus:border-white rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedRelTargetId) return;
                      onAddRelation(
                        selectedRelTargetId,
                        relLabel.trim() || 'Connection'
                      );
                    }}
                    className="w-full py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Connect Person
                  </button>
                </div>
              )}

              {connections.length === 0 ? (
                <p className="text-sm text-[#8E8E93]">
                  {otherPeople.length === 0
                    ? 'Add another person to connect relationships.'
                    : 'No relationships linked yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {connections.map((conn) => {
                    const other = activePeople.find((p) => p.id === conn.otherId);
                    if (!other) return null;
                    return (
                      <div
                        key={conn.relationId}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#151515] border border-[#242424]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPerson(other.id)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#242426] overflow-hidden flex items-center justify-center shrink-0">
                            {other.avatarBase64 ? (
                              <img
                                src={other.avatarBase64}
                                alt={other.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-semibold text-white">
                                {getInitials(other.name)}
                              </span>
                            )}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {other.name}
                            </div>
                            <div className="text-xs text-[#8E8E93]">
                              {conn.label}
                            </div>
                          </div>
                        </button>
                        {onRemoveRelation && (
                          <button
                            type="button"
                            onClick={() => onRemoveRelation(conn.relationId)}
                            aria-label={`Remove relationship with ${other.name}`}
                            className="p-1.5 rounded-full text-[#8E8E93] hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {tab === 'more' && (
            <section className="bg-[#0E0E0E] border border-[#222222] rounded-[20px] p-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#8E8E93]">Category</span>
                <span className="text-white font-medium">
                  {categoryName || 'Uncategorized'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#8E8E93]">Last Updated</span>
                <span className="text-white font-medium">
                  {new Date(person.updatedAt).toLocaleDateString()}
                </span>
              </div>
              {!person.isSelf && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="w-full mt-2 py-3 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] text-red-400 text-sm font-semibold hover:bg-[#221616] cursor-pointer"
                >
                  Move to Recycle Bin
                </button>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Full Uncropped Photo Preview */}
      {photoPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Person photo preview"
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col items-center justify-center p-6"
          onClick={() => setPhotoPreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setPhotoPreviewOpen(false)}
            aria-label="Close photo preview"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-[#1E1E1E] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {person.avatarBase64 ? (
            <img
              src={person.avatarBase64}
              alt={person.name}
              onClick={(e) => e.stopPropagation()}
              className="max-w-[92vw] max-h-[80vh] w-auto h-auto rounded-2xl object-contain border border-[#2E2E2E]"
            />
          ) : (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-56 h-56 rounded-2xl bg-[#1A1A1A] border border-[#2E2E2E] flex flex-col items-center justify-center gap-2 text-[#8E8E93]"
            >
              <User className="w-16 h-16" />
              <span className="text-sm">{person.name}</span>
            </div>
          )}
        </div>
      )}

      {/* Quick Contact Edit Sheet */}
      {quickField && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Add ${quickField}`}
          className="fixed inset-0 z-[60] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setQuickField(null)}
        >
          <form
            onSubmit={handleSaveQuickField}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#111113] border border-[#28282E] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6 space-y-3.5"
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto" />
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-white">
                {quickField === 'instagram'
                  ? 'Add Instagram'
                  : quickField === 'whatsapp'
                  ? 'Add WhatsApp'
                  : 'Add Phone Number'}
              </h2>
              <button
                type="button"
                onClick={() => setQuickField(null)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              autoFocus
              type={quickField === 'instagram' ? 'text' : 'tel'}
              value={quickValue}
              onChange={(e) => setQuickValue(e.target.value)}
              placeholder={
                quickField === 'instagram'
                  ? '@username or instagram.com/...'
                  : 'Phone number with country code'
              }
              aria-label={
                quickField === 'instagram'
                  ? 'Instagram username or link'
                  : quickField === 'whatsapp'
                  ? 'WhatsApp number'
                  : 'Phone number'
              }
              className="w-full bg-[#19191E] border border-[#2E2E36] focus:border-white rounded-[14px] px-4 py-3 text-[15px] text-white placeholder-[#6E6E73] outline-none"
            />
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQuickField(null)}
                className="flex-1 py-3 rounded-[14px] bg-[#1C1C22] border border-[#2E2E36] text-white font-medium cursor-pointer"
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
      )}
    </div>
  );
}

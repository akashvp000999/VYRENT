import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  Briefcase,
  Calendar,
  CircleDashed,
  Copy,
  Download,
  ExternalLink,
  FileAudio,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Home,
  Info,
  LayoutGrid,
  Link2,
  ListChecks,
  MapPin,
  Menu,
  Mic,
  MoreVertical,
  Network,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { TabIcon } from './TabIcon';
import { CategoriesView } from './people/CategoriesView';
import { ManageFieldsView } from './people/ManageFieldsView';
import { PersonDetailView } from './people/PersonDetailView';
import { RelationshipsView } from './people/RelationshipsView';
import { VoiceNoteSheet } from './people/VoiceNoteSheet';
import {
  AddCustomFieldSheet,
  AddInfoSheet,
  AddPersonSheet,
} from './PeopleModals';
import type {
  CustomFieldDefinition,
  CustomFieldEntry,
  MediaFileItem,
  PersonCategory,
  PersonInfoEntry,
  PersonProfile,
  RelationshipLink,
} from '../types/vault';
import {
  deleteFileBlob,
  downloadDataUrl,
  getFileBlob,
  openFileWithSystemApp,
  putFileBlob,
  readFileAsDataUrl,
} from '../utils/fileStore';
import {
  classifyFileCategory,
  createId,
  filterAndSortPeople,
  formatFileSize,
  formatRelativeTime,
  isPersonIncomplete,
  searchPeopleVault,
} from '../utils/linkParser';
import { triggerHaptic } from '../utils/haptics';
import {
  getInitials,
  loadCategories,
  loadFieldDefs,
  loadRelations,
  saveCategories,
  saveFieldDefs,
  saveRelations,
} from '../utils/peopleExtras';
import {
  exportFullVaultJson,
  hydratePeopleAndFiles,
  importFullVaultBackup,
  loadPeopleData,
  personAvatarBlobKey,
  savePeopleData,
  SELF_PERSON_ID,
} from '../utils/storage';
import {
  buildPeopleFromVCards,
  exportPeopleToVCards,
  isContactPickerSupported,
  parseVCards,
  pickSystemPhoneContacts,
  type ParsedContactCard,
} from '../utils/vcard';

interface PeopleAppScreenProps {
  initialSharedUrl?: string | null;
  initialPersonId?: string | null;
  onBackToVault: () => void;
  onOpenAbout: () => void;
  onToast: (message: string) => void;
}

// 0=Dashboard, 1=People, 2=Search, 3=Docs&Media, 4=RecycleBin, 5=Relationships, 6=ManageFields, 7=Categories
type Section = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function PeopleAppScreen({
  initialSharedUrl,
  initialPersonId,
  onBackToVault,
  onOpenAbout,
  onToast,
}: PeopleAppScreenProps) {
  const initialData = useMemo(() => loadPeopleData(), []);
  const [people, setPeople] = useState<PersonProfile[]>(initialData.people);
  const [files, setFiles] = useState<MediaFileItem[]>(initialData.files);
  const [relations, setRelations] = useState<RelationshipLink[]>(() =>
    loadRelations()
  );
  const [categories, setCategories] = useState<PersonCategory[]>(() =>
    loadCategories()
  );
  const [fieldDefs, setFieldDefs] = useState<CustomFieldDefinition[]>(() =>
    loadFieldDefs()
  );

  const [activeSection, setActiveSection] = useState<Section>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dashMenuOpen, setDashMenuOpen] = useState(false);
  const [showUpcomingSummary, setShowUpcomingSummary] = useState(false);
  const [rowMenuPersonId, setRowMenuPersonId] = useState<string | null>(null);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [voiceNoteOpen, setVoiceNoteOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  // People grid state
  const [peopleFilter, setPeopleFilter] = useState<0 | 1 | 2>(0);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );
  const [sortByName, setSortByName] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTypeFilter, setSearchTypeFilter] = useState(0);

  // Docs & Media filter
  const [mediaFilter, setMediaFilter] = useState(0);
  const [binTab, setBinTab] = useState<'people' | 'items'>('people');

  // Detail & sheets
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [personSheetState, setPersonSheetState] = useState<{
    open: boolean;
    existing: PersonProfile | null;
  }>({ open: false, existing: null });
  const [infoSheetState, setInfoSheetState] = useState<{
    open: boolean;
    personId?: string;
    prefillLink?: string | null;
  }>({ open: false });
  const [fieldSheetState, setFieldSheetState] = useState<{
    open: boolean;
    personId?: string;
  }>({ open: false });
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [filePickerPersonId, setFilePickerPersonId] = useState('');
  const [binPreview, setBinPreview] = useState<
    | { kind: 'person'; item: PersonProfile }
    | { kind: 'file'; item: MediaFileItem }
    | null
  >(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const contactsImportRef = useRef<HTMLInputElement>(null);
  const pendingFilePersonId = useRef<string | null>(null);

  const persist = (nextPeople: PersonProfile[], nextFiles: MediaFileItem[]) => {
    setPeople(nextPeople);
    setFiles(nextFiles);
    savePeopleData(nextPeople, nextFiles);
  };

  const persistRelations = (next: RelationshipLink[]) => {
    setRelations(next);
    saveRelations(next);
  };

  const persistCategories = (next: PersonCategory[]) => {
    setCategories(next);
    saveCategories(next);
  };

  const persistFieldDefs = (next: CustomFieldDefinition[]) => {
    setFieldDefs(next);
    saveFieldDefs(next);
  };

  const handleCreateInlineCategory = (name: string): PersonCategory => {
    const trimmed = name.trim();
    const existingCat = categories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingCat) return existingCat;
    const created: PersonCategory = {
      id: createId(),
      name: trimmed,
      description: 'Custom people group.',
    };
    persistCategories([...categories, created]);
    return created;
  };

  const handleDeleteCategory = (id: string) => {
    persistCategories(categories.filter((c) => c.id !== id));
    if (selectedCategoryId === id) setSelectedCategoryId(null);
    const updatedPeople = people.map((p) =>
      p.categoryId === id ? { ...p, categoryId: null } : p
    );
    persist(updatedPeople, files);
  };

  useEffect(() => {
    let active = true;
    void hydratePeopleAndFiles(initialData.people, initialData.files).then(
      (hydrated) => {
        if (!active) return;
        setPeople((prev) => {
          const map = new Map(hydrated.people.map((p) => [p.id, p]));
          const inPrev = new Set(prev.map((p) => p.id));
          const merged = prev.map((p) => {
            const db = map.get(p.id);
            if (!db) return p;
            return !p.avatarBase64 && db.avatarBase64
              ? { ...p, avatarBase64: db.avatarBase64 }
              : p;
          });
          return [...merged, ...hydrated.people.filter((p) => !inPrev.has(p.id))];
        });
        setFiles((prev) => {
          const map = new Map(hydrated.files.map((f) => [f.id, f]));
          const inPrev = new Set(prev.map((f) => f.id));
          const merged = prev.map((f) => {
            const db = map.get(f.id);
            if (!db) return f;
            return !f.dataBase64 && db.dataBase64 ? db : f;
          });
          return [...merged, ...hydrated.files.filter((f) => !inPrev.has(f.id))];
        });
      }
    );
    const onStorage = () => reloadAllFromStorage();
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialSharedUrl && initialSharedUrl.trim()) {
      const active = people.filter((p) => !p.isDeleted);
      if (active.length === 0) {
        onToast('Add a person first to attach info or links');
      } else {
        setInfoSheetState({
          open: true,
          personId: active[0].id,
          prefillLink: initialSharedUrl,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSharedUrl]);

  useEffect(() => {
    if (initialPersonId) {
      const exists = people.some((p) => p.id === initialPersonId && !p.isDeleted);
      if (exists) {
        setSelectedPersonId(initialPersonId);
        setActiveSection(1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPersonId]);

  const activePeople = useMemo(
    () => people.filter((p) => !p.isDeleted),
    [people]
  );
  const deletedPeople = useMemo(
    () => people.filter((p) => p.isDeleted),
    [people]
  );
  const activeFiles = useMemo(() => files.filter((f) => !f.isDeleted), [files]);
  const deletedFiles = useMemo(() => files.filter((f) => f.isDeleted), [files]);
  const recycleCount = deletedPeople.length + deletedFiles.length;

  const favouriteCount = activePeople.filter((p) => p.isFavourite).length;
  const incompleteCount = activePeople.filter(isPersonIncomplete).length;
  const upcomingPeople = activePeople.filter(
    (p) => p.upcomingDate && p.upcomingDate.trim().length > 0
  );

  const displayedPeople = useMemo(() => {
    const base = filterAndSortPeople(people, peopleFilter, sortByName);
    const catFiltered = !selectedCategoryId
      ? base
      : base.filter((p) => p.categoryId === selectedCategoryId);
    if (!sortByName) {
      return [...catFiltered].sort((a, b) => (a.isSelf ? -1 : b.isSelf ? 1 : 0));
    }
    return catFiltered;
  }, [people, peopleFilter, sortByName, selectedCategoryId]);

  const recentPeople = useMemo(
    () =>
      [...activePeople]
        .sort((a, b) => {
          if (a.isSelf && !b.isSelf) return -1;
          if (!a.isSelf && b.isSelf) return 1;
          return (
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        })
        .slice(0, 6),
    [activePeople]
  );

  const searchResults = useMemo(
    () =>
      searchPeopleVault(people, files, searchQuery, searchTypeFilter, null),
    [people, files, searchQuery, searchTypeFilter]
  );

  const syncRelationWithYou = (saved: PersonProfile) => {
    if (saved.isSelf || saved.id === SELF_PERSON_ID) return;
    const relLabel = saved.relationWithMe?.trim();
    if (!relLabel) return;
    const selfExists = people.some(
      (p) => !p.isDeleted && (p.isSelf || p.id === SELF_PERSON_ID)
    );
    if (!selfExists) return;
    const selfId =
      people.find((p) => p.isSelf)?.id ?? SELF_PERSON_ID;
    const existingIdx = relations.findIndex(
      (r) =>
        (r.sourceId === selfId && r.targetId === saved.id) ||
        (r.sourceId === saved.id && r.targetId === selfId)
    );
    if (existingIdx === -1) {
      persistRelations([
        ...relations,
        {
          id: createId(),
          sourceId: selfId,
          targetId: saved.id,
          label: relLabel,
        },
      ]);
    } else if (relations[existingIdx].label !== relLabel) {
      const next = [...relations];
      next[existingIdx] = { ...next[existingIdx], label: relLabel };
      persistRelations(next);
    }
  };

  const handleAutoSavePerson = (saved: PersonProfile) => {
    const exists = people.some((p) => p.id === saved.id);
    const next = exists
      ? people.map((p) => (p.id === saved.id ? saved : p))
      : [saved, ...people];
    persist(next, files);
    syncRelationWithYou(saved);
  };

  const handleSavePerson = (saved: PersonProfile) => {
    const exists = people.some((p) => p.id === saved.id);
    const next = exists
      ? people.map((p) => (p.id === saved.id ? saved : p))
      : [saved, ...people];
    persist(next, files);
    syncRelationWithYou(saved);
    triggerHaptic('success', true);
    onToast(exists ? 'Person updated' : 'Person added');
  };

  const handleOpenAddInfo = (personId?: string) => {
    if (activePeople.length === 0) {
      onToast('Add a person first to attach info or links');
      setPersonSheetState({ open: true, existing: null });
      return;
    }
    setInfoSheetState({
      open: true,
      personId: personId ?? activePeople[0].id,
      prefillLink: null,
    });
  };

  const handleSaveInfo = (personId: string, entry: PersonInfoEntry) => {
    const next = people.map((p) =>
      p.id === personId
        ? {
            ...p,
            updatedAt: new Date().toISOString(),
            entries: [entry, ...p.entries],
          }
        : p
    );
    persist(next, files);
    triggerHaptic('success', true);
    onToast(entry.type === 'link' ? 'Link saved' : 'Note added');
  };

  const handleOpenAddField = (personId?: string) => {
    if (activePeople.length === 0) {
      onToast('Add a person first');
      return;
    }
    setFieldSheetState({
      open: true,
      personId: personId ?? activePeople[0].id,
    });
  };

  const handleSaveField = (personId: string, field: CustomFieldEntry) => {
    const next = people.map((p) =>
      p.id === personId
        ? {
            ...p,
            updatedAt: new Date().toISOString(),
            customFields: [...p.customFields, field],
          }
        : p
    );
    persist(next, files);
    triggerHaptic('success', true);
    onToast('Field saved');
  };

  const triggerAddFile = (personId?: string) => {
    if (activePeople.length === 0) {
      onToast('Add a person first to attach files');
      setPersonSheetState({ open: true, existing: null });
      return;
    }
    if (personId && activePeople.some((p) => p.id === personId)) {
      pendingFilePersonId.current = personId;
      fileInputRef.current?.click();
      return;
    }
    setFilePickerPersonId(activePeople[0].id);
    setFilePickerOpen(true);
  };

  const openVoiceNote = () => {
    if (activePeople.length === 0) {
      onToast('Add a person first to attach voice notes');
      setPersonSheetState({ open: true, existing: null });
      return;
    }
    setVoiceNoteOpen(true);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetPersonId = pendingFilePersonId.current;
    if (!targetPersonId || !activePeople.some((p) => p.id === targetPersonId)) {
      onToast('Select a person to attach this file');
      return;
    }
    const category = classifyFileCategory(file.name, file.type);
    const dataBase64 = await readFileAsDataUrl(file);
    const fileId = createId();
    if (dataBase64) {
      await putFileBlob(fileId, dataBase64);
    }
    const nextFile: MediaFileItem = {
      id: fileId,
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || undefined,
      category,
      uploadedAt: new Date().toISOString(),
      personId: targetPersonId,
      previewBase64:
        (category === 'photo' || category === 'audio') && dataBase64
          ? dataBase64
          : null,
      dataBase64,
      isDeleted: false,
    };
    persist(people, [nextFile, ...files]);
    triggerHaptic('success', true);
    const owner = activePeople.find((p) => p.id === targetPersonId);
    onToast(owner ? `File added for ${owner.name}` : 'File added');
  };

  const handleOpenFile = async (file: MediaFileItem) => {
    const result = await openFileWithSystemApp(file);
    if (!result.ok) {
      onToast('No file content available');
      return;
    }
    triggerHaptic('selection', true);
  };

  const handleDownloadFile = async (file: MediaFileItem) => {
    const dataUrl =
      file.dataBase64 ?? (await getFileBlob(file.id)) ?? file.previewBase64;
    if (!dataUrl) {
      onToast('No file content available');
      return;
    }
    downloadDataUrl(dataUrl, file.name);
    onToast(`Downloading ${file.name}`);
  };

  const reloadAllFromStorage = () => {
    const fresh = loadPeopleData();
    setPeople(fresh.people);
    setFiles(fresh.files);
    setRelations(loadRelations());
    setCategories(loadCategories());
    setFieldDefs(loadFieldDefs());
    void hydratePeopleAndFiles(fresh.people, fresh.files).then((hydrated) => {
      setPeople(hydrated.people);
      setFiles(hydrated.files);
    });
  };

  const applyImportedContactCards = (cards: ParsedContactCard[]) => {
    if (cards.length === 0) {
      triggerHaptic('error', true);
      onToast('No contacts found in file');
      return;
    }
    const { nextPeople, added, updated } = buildPeopleFromVCards(cards, people);
    for (const p of nextPeople) {
      if (p.avatarBase64 && p.avatarBase64.startsWith('data:')) {
        void putFileBlob(personAvatarBlobKey(p.id), p.avatarBase64);
      }
    }
    persist(nextPeople, files);
    setImportExportOpen(false);
    triggerHaptic('success', true);
    const parts: string[] = [];
    if (added > 0) parts.push(`${added} added`);
    if (updated > 0) parts.push(`${updated} updated`);
    onToast(`Contacts synced (${parts.join(', ') || 'no changes'})`);
  };

  const handleImportContactsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const cards = parseVCards(raw);
      applyImportedContactCards(cards);
    };
    reader.onerror = () => {
      triggerHaptic('error', true);
      onToast('Could not read contacts file');
    };
    reader.readAsText(file);
  };

  const handlePickPhoneContacts = async () => {
    try {
      const cards = await pickSystemPhoneContacts();
      if (cards.length > 0) {
        applyImportedContactCards(cards);
      }
    } catch {
      onToast('Use Import Contacts (.vcf) to load all phone contacts');
    }
  };

  const handleExportContacts = () => {
    const active = people.filter((p) => !p.isDeleted);
    if (active.length === 0) {
      onToast('No contacts to export');
      return;
    }
    const vcf = exportPeopleToVCards(active);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyrent-contacts-${new Date().toISOString().slice(0, 10)}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerHaptic('success', true);
    onToast(`Exported ${active.length} contacts (.vcf)`);
  };

  const handleToggleFavourite = (personId: string) => {
    const next = people.map((p) =>
      p.id === personId ? { ...p, isFavourite: !p.isFavourite } : p
    );
    persist(next, files);
    triggerHaptic('selection', true);
  };

  const handleMovePersonToBin = (personId: string) => {
    const target = people.find((p) => p.id === personId);
    if (target?.isSelf || personId === SELF_PERSON_ID) {
      onToast('Default YOU profile cannot be deleted');
      return;
    }
    const next = people.map((p) =>
      p.id === personId ? { ...p, isDeleted: true } : p
    );
    persist(next, files);
    if (selectedPersonId === personId) setSelectedPersonId(null);
    triggerHaptic('medium', true);
    onToast('Moved to Recycle Bin');
  };

  const selectedPerson = selectedPersonId
    ? people.find((p) => p.id === selectedPersonId && !p.isDeleted) ?? null
    : null;

  if (selectedPerson) {
    return (
      <>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFilePicked}
        />
        <PersonDetailView
          person={selectedPerson}
          allPeople={people}
          files={files}
          relations={relations}
          categories={categories}
          onBack={() => setSelectedPersonId(null)}
          onEdit={() =>
            setPersonSheetState({ open: true, existing: selectedPerson })
          }
          onToggleFavourite={() => handleToggleFavourite(selectedPerson.id)}
          onDelete={() => handleMovePersonToBin(selectedPerson.id)}
          onAddInfo={() => handleOpenAddInfo(selectedPerson.id)}
          onAddField={() => handleOpenAddField(selectedPerson.id)}
          onDeleteField={(idx) => {
            const next = people.map((p) =>
              p.id === selectedPerson.id
                ? {
                    ...p,
                    customFields: p.customFields.filter((_, i) => i !== idx),
                  }
                : p
            );
            persist(next, files);
          }}
          onDeleteEntry={(entryId) => {
            const next = people.map((p) =>
              p.id === selectedPerson.id
                ? {
                    ...p,
                    entries: p.entries.filter((e) => e.id !== entryId),
                  }
                : p
            );
            persist(next, files);
          }}
          onAddFile={() => triggerAddFile(selectedPerson.id)}
          onDeleteFile={(fileId) => {
            const nextFiles = files.map((f) =>
              f.id === fileId ? { ...f, isDeleted: true } : f
            );
            persist(people, nextFiles);
            onToast('File moved to Recycle Bin');
          }}
          onOpenRelationships={() => {
            setSelectedPersonId(null);
            setActiveSection(5);
          }}
          onAddRelation={(targetId, label) => {
            if (!selectedPerson || targetId === selectedPerson.id) return;
            const exists = relations.some(
              (r) =>
                (r.sourceId === selectedPerson.id && r.targetId === targetId) ||
                (r.sourceId === targetId && r.targetId === selectedPerson.id)
            );
            if (exists) {
              onToast('Already connected');
              return;
            }
            const nextRel: RelationshipLink = {
              id: createId(),
              sourceId: selectedPerson.id,
              targetId,
              label: label.trim() || 'Connection',
            };
            persistRelations([...relations, nextRel]);
            triggerHaptic('success', true);
            onToast('Relationship linked');
          }}
          onRemoveRelation={(relationId) => {
            persistRelations(relations.filter((r) => r.id !== relationId));
            triggerHaptic('selection', true);
            onToast('Relationship removed');
          }}
          onQuickUpdateContact={(patch) => {
            const next = people.map((p) =>
              p.id === selectedPerson.id
                ? {
                    ...p,
                    ...patch,
                    updatedAt: new Date().toISOString(),
                  }
                : p
            );
            persist(next, files);
          }}
          onSelectPerson={(id) => setSelectedPersonId(id)}
          onToast={onToast}
        />

        <AddPersonSheet
          key={personSheetState.existing?.id ?? 'new-detail'}
          open={personSheetState.open}
          existing={personSheetState.existing}
          categories={categories}
          onCreateCategory={handleCreateInlineCategory}
          onAutoSave={handleAutoSavePerson}
          onClose={() => setPersonSheetState({ open: false, existing: null })}
          onSave={handleSavePerson}
        />
        <AddInfoSheet
          key={infoSheetState.open ? `info-${infoSheetState.personId ?? ''}` : 'info-closed'}
          open={infoSheetState.open}
          people={activePeople}
          initialPersonId={infoSheetState.personId}
          prefillLink={infoSheetState.prefillLink}
          onClose={() => setInfoSheetState({ open: false })}
          onSave={handleSaveInfo}
        />
        <AddCustomFieldSheet
          key={fieldSheetState.open ? `field-${fieldSheetState.personId ?? ''}` : 'field-closed'}
          open={fieldSheetState.open}
          people={activePeople}
          initialPersonId={fieldSheetState.personId}
          onClose={() => setFieldSheetState({ open: false })}
          onSave={handleSaveField}
        />
      </>
    );
  }

  const mediaCategories = ['All', 'Photos', 'Documents', 'Audio', 'Others'];
  const mediaKeys = ['all', 'photo', 'document', 'audio', 'other'];
  const filteredFiles =
    mediaFilter === 0
      ? activeFiles
      : activeFiles.filter((f) => f.category === mediaKeys[mediaFilter]);

  const searchFilterLabels = ['All', 'People', 'Notes', 'Files', 'Links', 'Fields'];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFilePicked}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pb-24">
        {/* SECTION 0: DASHBOARD */}
        {activeSection === 0 && (
          <div className="pt-2">
            <header className="h-14 flex items-center gap-2.5 relative">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <TabIcon name="people" className="w-6 h-6" />
              <h1 className="flex-1 text-[22px] font-bold tracking-tight">
                Dashboard
              </h1>
              <button
                type="button"
                onClick={() => setShowUpcomingSummary((v) => !v)}
                aria-label="Toggle upcoming dates summary"
                className={`p-2 rounded-full hover:bg-[#1A1A1A] cursor-pointer ${
                  showUpcomingSummary ? 'text-white bg-[#1A1A1A]' : 'text-[#C7C7CC]'
                }`}
              >
                <BarChart3 className="w-5 h-5" />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDashMenuOpen((v) => !v)}
                  aria-label="Dashboard options"
                  className="p-2 -mr-1 rounded-full text-[#C7C7CC] hover:text-white hover:bg-[#1A1A1A] cursor-pointer"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>
                {dashMenuOpen && (
                  <div className="absolute right-0 top-11 z-30 w-48 bg-[#141414] border border-[#2C2C2E] rounded-2xl shadow-xl py-1 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setDashMenuOpen(false);
                        setImportExportOpen(true);
                      }}
                      className="w-full px-4 py-2.5 text-sm text-left text-white hover:bg-[#1E1E1E] cursor-pointer"
                    >
                      Import / Export
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDashMenuOpen(false);
                        onBackToVault();
                      }}
                      className="w-full px-4 py-2.5 text-sm text-left text-white hover:bg-[#1E1E1E] cursor-pointer"
                    >
                      Back to VYRENT
                    </button>
                  </div>
                )}
              </div>
            </header>

            {showUpcomingSummary && (
              <section className="mb-3 bg-[#0E0E0E] border border-[#242424] rounded-[18px] p-4">
                <h2 className="text-sm font-semibold text-white mb-2">
                  Upcoming Dates ({upcomingPeople.length})
                </h2>
                {upcomingPeople.length === 0 ? (
                  <p className="text-xs text-[#8E8E93]">
                    No upcoming dates saved yet. Add one when editing a person.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {upcomingPeople.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPersonId(p.id)}
                        className="w-full flex items-center justify-between text-xs py-1 text-left hover:text-white text-[#C7C7CC] cursor-pointer"
                      >
                        <span className="font-medium text-white truncate">
                          {p.name}
                        </span>
                        <span className="text-[#8E8E93]">{p.upcomingDate}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 2x2 Stat Cards */}
            <section
              aria-label="Overview statistics"
              className="grid grid-cols-2 gap-3 mt-1"
            >
              <button
                type="button"
                onClick={() => {
                  setPeopleFilter(0);
                  setActiveSection(1);
                }}
                className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-3 py-3.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#161616] border border-[#262626] flex items-center justify-center shrink-0">
                  <TabIcon name="people" className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#8E8E93] whitespace-nowrap">
                    People
                  </div>
                  <div className="text-[21px] font-bold text-white leading-tight">
                    {activePeople.length}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPeopleFilter(1);
                  setActiveSection(1);
                }}
                className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-3 py-3.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#161616] border border-[#262626] flex items-center justify-center shrink-0">
                  <Star className="w-[17px] h-[17px] text-white" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#8E8E93] whitespace-nowrap">
                    Favourites
                  </div>
                  <div className="text-[21px] font-bold text-white leading-tight">
                    {favouriteCount}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPeopleFilter(2);
                  setActiveSection(1);
                }}
                className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-3 py-3.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#161616] border border-[#262626] flex items-center justify-center shrink-0">
                  <CircleDashed className="w-[17px] h-[17px] text-white" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#8E8E93] whitespace-nowrap">
                    Incomplete
                  </div>
                  <div className="text-[21px] font-bold text-white leading-tight">
                    {incompleteCount}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowUpcomingSummary((v) => !v)}
                className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-3 py-3.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#161616] border border-[#262626] flex items-center justify-center shrink-0">
                  <Calendar className="w-[17px] h-[17px] text-white" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#8E8E93] whitespace-nowrap">
                    Upcoming Dates
                  </div>
                  <div className="text-[21px] font-bold text-white leading-tight">
                    {upcomingPeople.length}
                  </div>
                </div>
              </button>
            </section>

            {/* Quick Actions (4 columns) */}
            <section className="mt-6">
              <h2 className="text-[15.5px] font-semibold text-white mb-3">
                Quick Actions
              </h2>
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPersonSheetState({ open: true, existing: null })
                  }
                  className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[18px] py-4 px-1 flex flex-col items-center gap-2 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-5 h-5 text-white" />
                  <span className="text-[11px] font-medium text-white truncate max-w-full">
                    Add Person
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAddInfo()}
                  className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[18px] py-4 px-1 flex flex-col items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileText className="w-5 h-5 text-white" />
                  <span className="text-[11px] font-medium text-white truncate max-w-full">
                    Add Info
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerAddFile()}
                  className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[18px] py-4 px-1 flex flex-col items-center gap-2 transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-5 h-5 text-white" />
                  <span className="text-[11px] font-medium text-white truncate max-w-full">
                    Add File
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openVoiceNote}
                  className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[18px] py-4 px-1 flex flex-col items-center gap-2 transition-colors cursor-pointer"
                >
                  <Mic className="w-5 h-5 text-white" />
                  <span className="text-[11px] font-medium text-white truncate max-w-full">
                    Voice Note
                  </span>
                </button>
              </div>
            </section>

            {/* Relationships Card */}
            <section className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15.5px] font-semibold text-white">
                  Relationships
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection', true);
                    setActiveSection(5);
                  }}
                  className="text-xs text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  Open map
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection', true);
                  setActiveSection(5);
                }}
                className="w-full bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-4 py-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-[#161616] border border-[#262626] flex items-center justify-center shrink-0">
                  <Network className="w-5 h-5 text-white" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold text-white">
                    {relations.length === 0
                      ? 'Connect your circle'
                      : `${relations.length} ${relations.length === 1 ? 'connection' : 'connections'}`}
                  </div>
                  <div className="text-[12px] text-[#8E8E93] truncate mt-0.5">
                    {relations.length === 0
                      ? 'Link people together & track how everyone connects'
                      : relations
                          .slice(0, 2)
                          .map((r) => {
                            const s = activePeople.find((p) => p.id === r.sourceId)?.name;
                            const t = activePeople.find((p) => p.id === r.targetId)?.name;
                            return s && t ? `${s} ↔ ${t}` : r.label;
                          })
                          .join(' · ')}
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-white text-black text-[11.5px] font-semibold shrink-0">
                  + Add
                </span>
              </button>
            </section>

            {/* Recent People */}
            <section className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15.5px] font-semibold text-white">
                  Recent People
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSection(1)}
                  className="text-xs text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  View all
                </button>
              </div>

              {recentPeople.length === 0 ? (
                <div className="bg-[#0B0B0B] border border-[#1E1E1E] rounded-[18px] p-6 text-center text-sm text-[#8E8E93]">
                  Nothing here yet. Tap + or Add Person to get started.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentPeople.map((person) => (
                    <div
                      key={person.id}
                      className="bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[20px] px-4 py-3 flex items-center gap-3.5 relative transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(person.id)}
                        className="flex-1 min-w-0 flex items-center gap-3.5 text-left cursor-pointer"
                      >
                        <span className="w-12 h-12 rounded-full bg-[#1C1C1E] overflow-hidden flex items-center justify-center shrink-0">
                          {person.avatarBase64 ? (
                            <img
                              src={person.avatarBase64}
                              alt={person.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-sm font-semibold text-[#C7C7CC]">
                              {getInitials(person.name)}
                            </span>
                          )}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[15.5px] font-semibold text-white truncate">
                              {person.name}
                            </span>
                            {person.isSelf && (
                              <span className="text-[9.5px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-white text-black shrink-0">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[12.5px] text-[#8E8E93] truncate mt-0.5">
                            Updated {formatRelativeTime(person.updatedAt)}
                            {person.role ? ` · ${person.role}` : ''}
                          </div>
                        </div>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setRowMenuPersonId((cur) =>
                              cur === person.id ? null : person.id
                            )
                          }
                          aria-label={`Actions for ${person.name}`}
                          className="p-2 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {rowMenuPersonId === person.id && (
                          <div className="absolute right-0 top-9 z-30 w-40 bg-[#141414] border border-[#2C2C2E] rounded-2xl shadow-xl py-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRowMenuPersonId(null);
                                setPersonSheetState({ open: true, existing: person });
                              }}
                              className="w-full px-3.5 py-2 text-xs text-left text-white hover:bg-[#1E1E1E] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRowMenuPersonId(null);
                                handleToggleFavourite(person.id);
                              }}
                              className="w-full px-3.5 py-2 text-xs text-left text-white hover:bg-[#1E1E1E] cursor-pointer"
                            >
                              {person.isFavourite ? 'Unfavourite' : 'Favourite'}
                            </button>
                            {!person.isSelf && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRowMenuPersonId(null);
                                  handleMovePersonToBin(person.id);
                                }}
                                className="w-full px-3.5 py-2 text-xs text-left text-red-400 hover:bg-[#1E1E1E] cursor-pointer"
                              >
                                Move to Bin
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* SECTION 1: PEOPLE GRID */}
        {activeSection === 1 && (
          <div className="pt-2">
            <header className="h-14 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="flex-1 text-[22px] font-bold">People</h1>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection', true);
                  setImportExportOpen(true);
                }}
                aria-label="Import or export contacts"
                title="Import / Export contacts (.vcf)"
                className="p-2 rounded-full bg-[#121214] border border-[#26262C] text-[#D1D1D6] hover:text-white hover:bg-[#1C1C20] cursor-pointer shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setPersonSheetState({ open: true, existing: null })
                }
                className="px-3.5 py-2 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Person
              </button>
            </header>

            <div className="flex items-center gap-2 mt-1 overflow-x-auto no-scrollbar">
              {[
                { id: 0 as const, label: `All ${activePeople.length}` },
                { id: 1 as const, label: 'Favourites' },
                { id: 2 as const, label: 'Incomplete' },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setPeopleFilter(chip.id);
                    if (chip.id === 0) setSelectedCategoryId(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                    peopleFilter === chip.id && !selectedCategoryId
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategoryId((cur) =>
                      cur === cat.id ? null : cat.id
                    )
                  }
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => setSortByName((v) => !v)}
                className="px-3.5 py-1.5 rounded-full bg-[#0E0E0E] border border-[#242424] text-xs text-[#C7C7CC] flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortByName ? 'A–Z' : 'Recent'}
              </button>
            </div>

            {displayedPeople.length === 0 ? (
              <div className="mt-6 bg-[#0B0B0B] border border-[#1E1E1E] rounded-[20px] p-8 text-center">
                <TabIcon
                  name="people"
                  className="w-14 h-14 mx-auto mb-3 opacity-85"
                />
                <p className="text-[15px] font-medium text-white">
                  No people here yet
                </p>
                <p className="text-[13px] text-[#8E8E93] mt-1">
                  Tap + Add Person to start building your circle.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 mt-4">
                {displayedPeople.map((person) => (
                  <div
                    key={person.id}
                    className="bg-[#0B0B0B] border border-[#1E1E1E] rounded-[20px] p-2.5 flex flex-col"
                  >
                    <div className="relative aspect-square rounded-[14px] overflow-hidden bg-[#18181A]">
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(person.id)}
                        aria-label={`Open ${person.name}`}
                        className="w-full h-full flex items-center justify-center cursor-pointer"
                      >
                        {person.avatarBase64 ? (
                          <img
                            src={person.avatarBase64}
                            alt={person.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-2xl font-bold text-[#8E8E93]">
                            {getInitials(person.name)}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavourite(person.id)}
                        aria-label={
                          person.isFavourite
                            ? `Unfavourite ${person.name}`
                            : `Favourite ${person.name}`
                        }
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 border border-[#3A3A3C] flex items-center justify-center cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            person.isFavourite
                              ? 'text-white fill-white'
                              : 'text-[#C7C7CC]'
                          }`}
                        />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(person.id)}
                      className="mt-2.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[15px] font-semibold text-white truncate">
                          {person.name}
                        </span>
                        {person.isSelf && (
                          <span className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-white text-black shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      {person.role && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[#8E8E93] mt-0.5 truncate">
                          <Briefcase className="w-3 h-3 shrink-0" />
                          <span className="truncate">{person.role}</span>
                        </div>
                      )}
                      {person.location && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[#8E8E93] mt-0.5 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{person.location}</span>
                        </div>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: SEARCH */}
        {activeSection === 2 && (
          <div className="pt-2">
            <header className="h-14 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection(0)}
                aria-label="Back"
                className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-[20px] font-bold">Search</h1>
            </header>

            <div className="mt-1 flex items-center gap-2 bg-[#121212] border border-[#262626] rounded-full px-4 h-12">
              <Search className="w-4 h-4 text-[#8E8E93] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people, notes, links, files..."
                aria-label="Search people vault"
                className="flex-1 bg-transparent text-sm text-white placeholder-[#8E8E93] outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar">
              {searchFilterLabels.map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setSearchTypeFilter(idx)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border cursor-pointer ${
                    searchTypeFilter === idx
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              {searchResults.length === 0 ? (
                <div className="bg-[#0B0B0B] border border-[#1E1E1E] rounded-[18px] p-6 text-center text-sm text-[#8E8E93]">
                  {searchQuery.trim()
                    ? 'No matching results found.'
                    : 'Type to search across your People vault.'}
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      if (res.personId) setSelectedPersonId(res.personId);
                    }}
                    className="w-full bg-[#0B0B0B] border border-[#1E1E1E] hover:bg-[#141414] rounded-[16px] px-4 py-3 text-left flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#18181A] flex items-center justify-center shrink-0">
                      {res.kind === 'file' ? (
                        <FileText className="w-4 h-4 text-white" />
                      ) : res.kind === 'link' ? (
                        <Link2 className="w-4 h-4 text-white" />
                      ) : (
                        <TabIcon name="people" className="w-5 h-5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {res.title}
                      </div>
                      <div className="text-xs text-[#8E8E93] truncate">
                        {res.subtitle}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: DOCUMENTS & MEDIA */}
        {activeSection === 3 && (
          <div className="pt-2">
            <header className="h-14 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection(0)}
                aria-label="Back"
                className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="flex-1 text-[19px] font-bold truncate">
                Documents & Media
              </h1>
              <button
                type="button"
                onClick={() => triggerAddFile()}
                className="px-3.5 py-2 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add File
              </button>
            </header>

            <div className="flex items-center gap-2 mt-1 overflow-x-auto no-scrollbar">
              {mediaCategories.map((cat, idx) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMediaFilter(idx)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border cursor-pointer ${
                    mediaFilter === idx
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredFiles.length === 0 ? (
              <div className="mt-6 bg-[#0B0B0B] border border-[#1E1E1E] rounded-[18px] p-8 text-center text-sm text-[#8E8E93]">
                No files in this category yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
                {filteredFiles.map((file) => {
                  const ownerName = people.find(
                    (p) => p.id === file.personId
                  )?.name;
                  return (
                    <div
                      key={file.id}
                      className="bg-[#0B0B0B] border border-[#1E1E1E] rounded-[16px] p-2.5 flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenFile(file)}
                        aria-label={`Open ${file.name} with system app`}
                        className="aspect-square rounded-xl bg-[#161616] flex items-center justify-center overflow-hidden cursor-pointer hover:bg-[#1E1E1E] transition-colors"
                      >
                        {file.category === 'photo' && file.previewBase64 ? (
                          <img
                            src={file.previewBase64}
                            alt={file.name}
                            className="w-full h-full object-cover"
                          />
                        ) : file.category === 'audio' ? (
                          <FileAudio className="w-8 h-8 text-white" />
                        ) : (
                          <FileText className="w-8 h-8 text-white" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenFile(file)}
                        className="mt-2 min-w-0 w-full text-left cursor-pointer"
                      >
                        <div className="text-[12px] font-medium text-white truncate">
                          {file.name}
                        </div>
                        <div className="text-[10.5px] text-[#8E8E93] truncate">
                          {ownerName ? `${ownerName} · ` : ''}
                          {formatFileSize(file.sizeBytes)}
                        </div>
                      </button>
                      <div className="mt-1.5 pt-1.5 border-t border-[#1A1A1A] flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenFile(file)}
                          aria-label={`Open ${file.name}`}
                          title="Open with system app"
                          className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white hover:bg-[#1A1A1A] cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(file)}
                          aria-label={`Download ${file.name}`}
                          className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white hover:bg-[#1A1A1A] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextFiles = files.map((f) =>
                              f.id === file.id ? { ...f, isDeleted: true } : f
                            );
                            persist(people, nextFiles);
                            onToast('Moved to Recycle Bin');
                          }}
                          aria-label={`Delete ${file.name}`}
                          className="p-1.5 rounded-lg text-[#8E8E93] hover:text-red-400 hover:bg-[#1A1A1A] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {file.category === 'audio' && file.previewBase64 && (
                        <audio
                          controls
                          src={file.previewBase64}
                          className="w-full h-6 mt-1.5"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SECTION 4: RECYCLE BIN */}
        {activeSection === 4 && (
          <div className="pt-2">
            <header className="h-14 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection(0)}
                aria-label="Back"
                className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="flex-1 text-[20px] font-bold">Recycle Bin</h1>
              {recycleCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    files
                      .filter((f) => f.isDeleted)
                      .forEach((f) => void deleteFileBlob(f.id));
                    persist(
                      people.filter((p) => !p.isDeleted),
                      files.filter((f) => !f.isDeleted)
                    );
                    onToast('Recycle Bin emptied');
                  }}
                  className="text-xs text-red-400 font-medium cursor-pointer"
                >
                  Empty
                </button>
              )}
            </header>

            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => setBinTab('people')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                  binTab === 'people'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                }`}
              >
                People ({deletedPeople.length})
              </button>
              <button
                type="button"
                onClick={() => setBinTab('items')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                  binTab === 'items'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0E0E0E] text-[#C7C7CC] border-[#262626]'
                }`}
              >
                Items ({deletedFiles.length})
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {binTab === 'people' ? (
                deletedPeople.length === 0 ? (
                  <p className="text-sm text-[#8E8E93] text-center py-10">
                    No deleted people.
                  </p>
                ) : (
                  deletedPeople.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        triggerHaptic('selection', true);
                        setBinPreview({ kind: 'person', item: p });
                      }}
                      className="bg-[#0B0B0B] border border-[#1E1E1E] hover:border-[#34343C] rounded-[18px] px-4 py-3.5 flex items-center gap-3 cursor-pointer transition-colors"
                    >
                      <span className="w-10 h-10 rounded-full bg-[#1C1C1E] overflow-hidden flex items-center justify-center text-xs font-semibold text-white shrink-0">
                        {p.avatarBase64 ? (
                          <img
                            src={p.avatarBase64}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          getInitials(p.name)
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-[#8E8E93] truncate">
                          {[p.role, p.phone, p.location].filter(Boolean).join(' · ') || 'Tap to view details'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          persist(
                            people.map((x) =>
                              x.id === p.id ? { ...x, isDeleted: false } : x
                            ),
                            files
                          );
                          onToast('Restored');
                        }}
                        aria-label={`Restore ${p.name}`}
                        className="p-2 rounded-full bg-[#1A1A1A] text-white cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          persist(
                            people.filter((x) => x.id !== p.id),
                            files
                          );
                          onToast('Deleted permanently');
                        }}
                        aria-label={`Delete ${p.name} permanently`}
                        className="p-2 rounded-full bg-[#1A1A1A] text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )
              ) : deletedFiles.length === 0 ? (
                <p className="text-sm text-[#8E8E93] text-center py-10">
                  No deleted files.
                </p>
              ) : (
                deletedFiles.map((f) => {
                  const thumb = f.category === 'photo' ? f.previewBase64 ?? f.dataBase64 : null;
                  return (
                    <div
                      key={f.id}
                      onClick={() => {
                        triggerHaptic('selection', true);
                        setBinPreview({ kind: 'file', item: f });
                      }}
                      className="bg-[#0B0B0B] border border-[#1E1E1E] hover:border-[#34343C] rounded-[18px] px-4 py-3.5 flex items-center gap-3 cursor-pointer transition-colors"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={f.name}
                          className="w-10 h-10 rounded-xl object-cover border border-[#2A2A2E] shrink-0"
                        />
                      ) : f.category === 'audio' ? (
                        <FileAudio className="w-5 h-5 text-white shrink-0" />
                      ) : (
                        <FileText className="w-5 h-5 text-white shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {f.name}
                        </div>
                        <div className="text-xs text-[#8E8E93] truncate">
                          {formatFileSize(f.sizeBytes)} · {f.category} · Tap for preview
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          persist(
                            people,
                            files.map((x) =>
                              x.id === f.id ? { ...x, isDeleted: false } : x
                            )
                          );
                          onToast('Restored');
                        }}
                        aria-label={`Restore ${f.name}`}
                        className="p-2 rounded-full bg-[#1A1A1A] text-white cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteFileBlob(f.id);
                          persist(
                            people,
                            files.filter((x) => x.id !== f.id)
                          );
                          onToast('Deleted permanently');
                        }}
                        aria-label={`Delete ${f.name} permanently`}
                        className="p-2 rounded-full bg-[#1A1A1A] text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* SECTION 5: RELATIONSHIPS */}
        {activeSection === 5 && (
          <RelationshipsView
            people={people}
            relations={relations}
            onSaveRelations={persistRelations}
            onSelectPerson={(id) => setSelectedPersonId(id)}
            onBack={() => setActiveSection(0)}
            onToast={onToast}
          />
        )}

        {/* SECTION 6: MANAGE FIELDS */}
        {activeSection === 6 && (
          <ManageFieldsView
            fieldDefs={fieldDefs}
            onSave={persistFieldDefs}
            onBack={() => setActiveSection(0)}
            onToast={onToast}
          />
        )}

        {/* SECTION 7: CATEGORIES & SECTIONS */}
        {activeSection === 7 && (
          <CategoriesView
            categories={categories}
            people={people}
            onSave={persistCategories}
            onDeleteCategory={handleDeleteCategory}
            onBack={() => setActiveSection(0)}
            onToast={onToast}
          />
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-30 bg-[#0A0A0A]/95 backdrop-blur border-t border-[#1C1C1E]"
      >
        <div className="max-w-3xl mx-auto h-[68px] px-4 flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveSection(0)}
            className={`flex flex-col items-center gap-1 text-[11px] cursor-pointer ${
              activeSection === 0 ? 'text-white' : 'text-[#8E8E93]'
            }`}
          >
            <Home className="w-5 h-5" />
            Home
          </button>

          <button
            type="button"
            onClick={() => setActiveSection(1)}
            className={`flex flex-col items-center gap-1 text-[11px] cursor-pointer ${
              activeSection === 1 ? 'text-white' : 'text-[#8E8E93]'
            }`}
          >
            <TabIcon
              name="people"
              className={`w-5 h-5 ${
                activeSection === 1 ? 'opacity-100' : 'opacity-65'
              }`}
            />
            People
          </button>

          <button
            type="button"
            onClick={() => setCreateSheetOpen(true)}
            aria-label="Create"
            className="w-12 h-12 rounded-full bg-[#18181A] border border-[#2C2C2E] text-white flex items-center justify-center hover:bg-[#242426] cursor-pointer"
          >
            <Plus className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection(2)}
            className={`flex flex-col items-center gap-1 text-[11px] cursor-pointer ${
              activeSection === 2 ? 'text-white' : 'text-[#8E8E93]'
            }`}
          >
            <Search className="w-5 h-5" />
            Search
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center gap-1 text-[11px] text-[#8E8E93] hover:text-white cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            Menu
          </button>
        </div>
      </nav>

      {/* Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-[290px] max-w-[82vw] h-full bg-[#0C0C0C] border-r border-[#1F1F1F] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 flex items-center gap-3 border-b border-[#1C1C1E]">
              <div className="w-11 h-11 rounded-full bg-[#18181A] border border-[#2A2A2D] flex items-center justify-center shrink-0">
                <TabIcon name="people" className="w-7 h-7" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-white truncate">
                  People
                </div>
                <div className="text-[11.5px] text-[#8E8E93] truncate">
                  VYRENT
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {[
                { label: 'Dashboard', icon: Home, section: 0 as Section },
                { label: 'People', isPeopleIcon: true, section: 1 as Section },
                { label: 'Search', icon: Search, section: 2 as Section },
                { label: 'Relationships', icon: Network, section: 5 as Section },
                { label: 'Documents & Media', icon: Folder, section: 3 as Section },
                {
                  label: recycleCount > 0 ? `Recycle Bin` : 'Recycle Bin',
                  badge: recycleCount > 0 ? String(recycleCount) : undefined,
                  icon: Trash2,
                  section: 4 as Section,
                },
              ].map((item) => {
                const active = activeSection === item.section;
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.section);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#18181A] text-white font-semibold'
                        : 'text-[#C7C7CC] hover:bg-[#141414]'
                    }`}
                  >
                    {item.isPeopleIcon ? (
                      <TabIcon name="people" className="w-5 h-5" />
                    ) : Icon ? (
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                    ) : null}
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {item.badge && (
                      <span className="text-xs text-[#8E8E93]">{item.badge}</span>
                    )}
                  </button>
                );
              })}

              <div className="my-3 h-px bg-[#1E1E1E]" />

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setImportExportOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] text-[#C7C7CC] hover:bg-[#141414] cursor-pointer"
              >
                <ArrowLeftRight className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-left">Import / Export</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection(6);
                  setDrawerOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] cursor-pointer ${
                  activeSection === 6
                    ? 'bg-[#18181A] text-white font-semibold'
                    : 'text-[#C7C7CC] hover:bg-[#141414]'
                }`}
              >
                <ListChecks className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-left">Manage Fields</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection(7);
                  setDrawerOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] cursor-pointer ${
                  activeSection === 7
                    ? 'bg-[#18181A] text-white font-semibold'
                    : 'text-[#C7C7CC] hover:bg-[#141414]'
                }`}
              >
                <LayoutGrid className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-left">Categories & Sections</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenAbout();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] text-[#C7C7CC] hover:bg-[#141414] cursor-pointer"
              >
                <Info className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-left">About</span>
              </button>
            </nav>

            <div className="p-3 border-t border-[#1C1C1E]">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onBackToVault();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14.5px] text-white hover:bg-[#18181A] cursor-pointer"
              >
                <ArrowLeft className="w-[18px] h-[18px]" />
                Back to VYRENT
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Center Create Sheet */}
      {createSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCreateSheetOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <h2 className="text-lg font-bold text-white mb-3">Create</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Add Person',
                  icon: UserPlus,
                  action: () => setPersonSheetState({ open: true, existing: null }),
                },
                {
                  label: 'Add Info',
                  icon: FileText,
                  action: () => handleOpenAddInfo(),
                },
                {
                  label: 'Add File',
                  icon: FilePlus2,
                  action: () => triggerAddFile(),
                },
                {
                  label: 'Voice Note',
                  icon: Mic,
                  action: openVoiceNote,
                },
                {
                  label: 'Add Relation',
                  icon: Network,
                  action: () => setActiveSection(5),
                },
                {
                  label: 'Add Category',
                  icon: FolderPlus,
                  action: () => setActiveSection(7),
                },
              ].map(({ label, icon: Icon, action }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setCreateSheetOpen(false);
                    action();
                  }}
                  className="bg-[#18181A] border border-[#262626] hover:bg-[#222224] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer"
                >
                  <Icon className="w-5 h-5 text-white shrink-0" />
                  <span className="text-sm font-medium text-white truncate">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full Import / Export Modal (includes files, PDFs, images, audio, docs & all data) */}
      {importExportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="people-backup-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setImportExportOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <h2 id="people-backup-title" className="text-lg font-bold text-white">
                Import / Export
              </h2>
              <button
                type="button"
                onClick={() => setImportExportOpen(false)}
                aria-label="Close"
                className="p-1 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#8E8E93] mb-3.5">
              Includes everything: people, photos, PDFs, audio, documents,
              categories, relations, custom fields, shopping items, and websites.
            </p>
            <div className="space-y-2">
              <div className="p-3 rounded-2xl bg-[#16161A] border border-[#282830] space-y-2 mb-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Users className="w-4 h-4 text-sky-300" />
                  Phone Contacts (.vcf)
                </div>
                <p className="text-[11px] text-[#8E8E93] leading-snug">
                  Auto-fill every field from system Contacts (phone, email, birthday, address, Instagram, notes & photo) or export back to your phone.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => contactsImportRef.current?.click()}
                    className="py-2.5 px-2 rounded-xl bg-white text-black font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import .vcf
                  </button>
                  <button
                    type="button"
                    onClick={handleExportContacts}
                    className="py-2.5 px-2 rounded-xl bg-[#222228] border border-[#34343C] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .vcf
                  </button>
                </div>
                {isContactPickerSupported() && (
                  <button
                    type="button"
                    onClick={() => void handlePickPhoneContacts()}
                    className="w-full py-2 rounded-xl bg-[#1D2430] border border-sky-400/30 text-sky-200 font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Pick from Phone Contacts
                  </button>
                )}
                <input
                  ref={contactsImportRef}
                  type="file"
                  accept=".vcf,text/vcard,text/x-vcard"
                  className="hidden"
                  onChange={handleImportContactsFile}
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  const json = await exportFullVaultJson();
                  const blob = new Blob([json], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `vyrent-full-backup-${new Date()
                    .toISOString()
                    .slice(0, 10)}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                  triggerHaptic('success', true);
                  onToast('Full backup downloaded (including all files)');
                }}
                className="w-full py-3 rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Full Backup (.json)
              </button>

              <button
                type="button"
                onClick={() => importFileInputRef.current?.click()}
                className="w-full py-3 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#222222] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Import Backup File (.json)
              </button>
              <input
                ref={importFileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    const raw =
                      typeof reader.result === 'string' ? reader.result : '';
                    const res = await importFullVaultBackup(raw);
                    if (!res.ok) {
                      triggerHaptic('error', true);
                      onToast(res.summary);
                      return;
                    }
                    reloadAllFromStorage();
                    setImportExportOpen(false);
                    triggerHaptic('success', true);
                    onToast(res.summary);
                  };
                  reader.readAsText(file);
                }}
              />

              <button
                type="button"
                onClick={async () => {
                  const json = await exportFullVaultJson();
                  try {
                    await navigator.clipboard.writeText(json);
                    triggerHaptic('success', true);
                    onToast('Full backup JSON copied');
                  } catch {
                    setImportText(json);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-[#141414] border border-[#262626] text-[#C7C7CC] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Full Backup JSON
              </button>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Or paste full backup JSON here..."
              rows={3}
              className="w-full mt-3 bg-[#1A1A1A] border border-[#2C2C2E] rounded-xl p-3 text-xs text-white font-mono outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await importFullVaultBackup(importText);
                if (!res.ok) {
                  triggerHaptic('error', true);
                  onToast(res.summary);
                  return;
                }
                reloadAllFromStorage();
                setImportText('');
                setImportExportOpen(false);
                triggerHaptic('success', true);
                onToast(res.summary);
              }}
              className="w-full mt-2 py-2.5 rounded-xl bg-[#1A1A1A] border border-[#2C2C2E] text-white text-sm font-medium cursor-pointer"
            >
              Restore Pasted JSON
            </button>
          </div>
        </div>
      )}

      {/* Recycle Bin Full Details Preview Modal */}
      {binPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recycle bin item details"
          onClick={() => setBinPreview(null)}
          className="fixed inset-0 z-[60] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#111113] border border-[#26262C] rounded-t-[26px] sm:rounded-[26px] p-5 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white truncate">
                {binPreview.kind === 'person' ? 'Deleted Person' : 'Deleted File'}
              </h2>
              <button
                type="button"
                onClick={() => setBinPreview(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {binPreview.kind === 'person' ? (() => {
              const p = binPreview.item;
              const linkedFiles = files.filter((f) => f.personId === p.id);
              const detailRows = [
                { label: 'Role / Occupation', value: p.role },
                { label: 'Relation', value: p.relationWithMe },
                { label: 'Phone', value: p.phone },
                { label: 'WhatsApp', value: p.whatsapp },
                { label: 'Instagram', value: p.instagram },
                { label: 'Email', value: p.email },
                { label: 'Birthday', value: p.dateOfBirth },
                { label: 'Location', value: p.location },
                { label: 'School', value: p.school },
                { label: 'College', value: p.college },
                { label: 'Upcoming Date', value: p.upcomingDate },
              ].filter((r) => r.value && r.value.trim().length > 0);
              return (
                <div className="space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-16 h-16 rounded-2xl bg-[#1C1C20] border border-[#2E2E36] overflow-hidden flex items-center justify-center shrink-0">
                      {p.avatarBase64 ? (
                        <img
                          src={p.avatarBase64}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xl font-bold text-white">
                          {getInitials(p.name)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg font-bold text-white truncate">{p.name}</div>
                      <div className="text-xs text-[#8E8E93] mt-0.5">
                        {linkedFiles.length} {linkedFiles.length === 1 ? 'file' : 'files'} · {p.entries.length} {p.entries.length === 1 ? 'entry' : 'entries'} · {p.customFields.length} custom fields
                      </div>
                    </div>
                  </div>

                  {detailRows.length > 0 && (
                    <dl className="bg-[#0B0B0D] border border-[#222228] rounded-2xl divide-y divide-[#1A1A20]">
                      {detailRows.map((row) => (
                        <div key={row.label} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                          <dt className="text-[#8E8E93] shrink-0">{row.label}</dt>
                          <dd className="text-white text-right break-all">{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {p.notes && (
                    <div className="bg-[#0B0B0D] border border-[#222228] rounded-2xl p-3.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93] mb-1">
                        Notes
                      </div>
                      <p className="text-xs text-[#E5E5EA] whitespace-pre-wrap">{p.notes}</p>
                    </div>
                  )}

                  {p.customFields.length > 0 && (
                    <div className="bg-[#0B0B0D] border border-[#222228] rounded-2xl divide-y divide-[#1A1A20]">
                      {p.customFields.map((cf, idx) => (
                        <div key={`${cf.label}-${idx}`} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                          <span className="text-[#8E8E93] shrink-0">{cf.label}</span>
                          <span className="text-white text-right break-all">{cf.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {p.entries.length > 0 && (
                    <div className="bg-[#0B0B0D] border border-[#222228] rounded-2xl p-3.5 space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                        Saved Notes & Links
                      </div>
                      {p.entries.map((entry) => (
                        <div key={entry.id} className="text-xs">
                          <div className="font-semibold text-white">{entry.title || entry.type}</div>
                          <div className="text-[#A1A1AA] break-all">{entry.content}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        persist(
                          people.map((x) =>
                            x.id === p.id ? { ...x, isDeleted: false } : x
                          ),
                          files
                        );
                        setBinPreview(null);
                        onToast('Restored');
                      }}
                      className="flex-1 py-3 rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        persist(
                          people.filter((x) => x.id !== p.id),
                          files
                        );
                        setBinPreview(null);
                        onToast('Deleted permanently');
                      }}
                      className="flex-1 py-3 rounded-xl bg-[#2A1515] text-[#FF6961] font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Forever
                    </button>
                  </div>
                </div>
              );
            })() : (() => {
              const f = binPreview.item;
              const owner = people.find((p) => p.id === f.personId);
              const payload = f.dataBase64 ?? f.previewBase64 ?? null;
              return (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#0B0B0D] border border-[#222228] p-3 flex flex-col items-center justify-center overflow-hidden">
                    {f.category === 'photo' && payload ? (
                      <img
                        src={payload}
                        alt={f.name}
                        className="max-h-60 w-auto rounded-xl object-contain"
                      />
                    ) : f.category === 'audio' && payload ? (
                      <audio controls src={payload} className="w-full" />
                    ) : (
                      <div className="py-6 flex flex-col items-center gap-2 text-[#C7C7CC]">
                        <FileText className="w-10 h-10 text-white" />
                        <span className="text-xs">{f.mimeType || f.category}</span>
                      </div>
                    )}
                  </div>

                  <dl className="bg-[#0B0B0D] border border-[#222228] rounded-2xl divide-y divide-[#1A1A20]">
                    <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <dt className="text-[#8E8E93]">File name</dt>
                      <dd className="text-white text-right break-all">{f.name}</dd>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <dt className="text-[#8E8E93]">Type</dt>
                      <dd className="text-white capitalize">{f.category}{f.mimeType ? ` · ${f.mimeType}` : ''}</dd>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <dt className="text-[#8E8E93]">Size</dt>
                      <dd className="text-white">{formatFileSize(f.sizeBytes)}</dd>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <dt className="text-[#8E8E93]">Linked person</dt>
                      <dd className="text-white">{owner?.name || 'None'}</dd>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <dt className="text-[#8E8E93]">Uploaded</dt>
                      <dd className="text-white">{formatRelativeTime(f.uploadedAt)}</dd>
                    </div>
                  </dl>

                  {payload && (
                    <button
                      type="button"
                      onClick={() => void handleOpenFile(f)}
                      className="w-full py-2.5 rounded-xl bg-[#1A1A1F] border border-[#2E2E36] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open / Download File
                    </button>
                  )}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        persist(
                          people,
                          files.map((x) =>
                            x.id === f.id ? { ...x, isDeleted: false } : x
                          )
                        );
                        setBinPreview(null);
                        onToast('Restored');
                      }}
                      className="flex-1 py-3 rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteFileBlob(f.id);
                        persist(
                          people,
                          files.filter((x) => x.id !== f.id)
                        );
                        setBinPreview(null);
                        onToast('Deleted permanently');
                      }}
                      className="flex-1 py-3 rounded-xl bg-[#2A1515] text-[#FF6961] font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Forever
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Person Picker Modal (enforces files can only be added for a person) */}
      {filePickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="file-person-picker-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setFilePickerOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-3">
              <h2
                id="file-person-picker-title"
                className="text-lg font-bold text-white"
              >
                Attach File to Person
              </h2>
              <button
                type="button"
                onClick={() => setFilePickerOpen(false)}
                aria-label="Close"
                className="p-1 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#8E8E93] mb-3">
              Files can only be attached to a person. Choose who this file
              belongs to.
            </p>
            <label htmlFor="file-owner-select" className="sr-only">
              Select person
            </label>
            <select
              id="file-owner-select"
              value={filePickerPersonId}
              onChange={(e) => setFilePickerPersonId(e.target.value)}
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-sm text-white outline-none"
            >
              {activePeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setFilePickerOpen(false)}
                className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!filePickerPersonId) return;
                  pendingFilePersonId.current = filePickerPersonId;
                  setFilePickerOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold cursor-pointer"
              >
                Choose File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sheets */}
      <AddPersonSheet
        key={personSheetState.existing?.id ?? (personSheetState.open ? 'new' : 'closed')}
        open={personSheetState.open}
        existing={personSheetState.existing}
        categories={categories}
        onCreateCategory={handleCreateInlineCategory}
        onAutoSave={handleAutoSavePerson}
        onClose={() => setPersonSheetState({ open: false, existing: null })}
        onSave={handleSavePerson}
      />
      <AddInfoSheet
        key={infoSheetState.open ? `info-${infoSheetState.personId ?? ''}` : 'info-closed'}
        open={infoSheetState.open}
        people={activePeople}
        initialPersonId={infoSheetState.personId}
        prefillLink={infoSheetState.prefillLink}
        onClose={() => setInfoSheetState({ open: false })}
        onSave={handleSaveInfo}
      />
      <AddCustomFieldSheet
        key={fieldSheetState.open ? `field-${fieldSheetState.personId ?? ''}` : 'field-closed'}
        open={fieldSheetState.open}
        people={activePeople}
        initialPersonId={fieldSheetState.personId}
        onClose={() => setFieldSheetState({ open: false })}
        onSave={handleSaveField}
      />
      <VoiceNoteSheet
        open={voiceNoteOpen}
        people={people}
        onClose={() => setVoiceNoteOpen(false)}
        onSaveFile={(f) => persist(people, [f, ...files])}
        onToast={onToast}
      />
    </div>
  );
}

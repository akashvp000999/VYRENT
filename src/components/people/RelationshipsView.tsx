import { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import type { PersonProfile, RelationshipLink } from '../../types/vault';
import { createId } from '../../utils/linkParser';
import { triggerHaptic } from '../../utils/haptics';
import {
  getConnectionsForPerson,
  getInitials,
} from '../../utils/peopleExtras';

interface RelationshipsViewProps {
  people: PersonProfile[];
  relations: RelationshipLink[];
  onSaveRelations: (next: RelationshipLink[]) => void;
  onSelectPerson: (personId: string) => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

const PRESET_LABELS = [
  'Friend',
  'Colleague',
  'Family',
  'Father',
  'Mother',
  'Sibling',
  'Partner',
  'Associate',
  'Mentor',
];

export function RelationshipsView({
  people,
  relations,
  onSaveRelations,
  onSelectPerson,
  onBack,
  onToast,
}: RelationshipsViewProps) {
  const activePeople = useMemo(
    () => people.filter((p) => !p.isDeleted),
    [people]
  );
  const activeIds = useMemo(
    () => new Set(activePeople.map((p) => p.id)),
    [activePeople]
  );
  const selfPerson = useMemo(
    () => activePeople.find((p) => p.isSelf) ?? activePeople[0] ?? null,
    [activePeople]
  );
  const [mode, setMode] = useState<'graph' | 'list'>('graph');
  const [centerId, setCenterId] = useState<string>(selfPerson?.id ?? '');
  const [addOpen, setAddOpen] = useState(false);
  const [sourceId, setSourceId] = useState<string>(selfPerson?.id ?? '');
  const [targetId, setTargetId] = useState<string>(
    activePeople.find((p) => p.id !== selfPerson?.id)?.id ?? ''
  );
  const [label, setLabel] = useState('Friend');

  const resolvedCenterId = activeIds.has(centerId)
    ? centerId
    : selfPerson?.id ?? '';
  const centerPerson = activePeople.find((p) => p.id === resolvedCenterId) ?? null;

  const connections = useMemo(
    () =>
      resolvedCenterId
        ? getConnectionsForPerson(resolvedCenterId, relations, activeIds)
        : [],
    [resolvedCenterId, relations, activeIds]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId || !targetId || sourceId === targetId) {
      onToast('Pick two different people');
      return;
    }
    const cleanLabel = label.trim() || 'Connection';
    const next: RelationshipLink[] = [
      ...relations,
      { id: createId(), sourceId, targetId, label: cleanLabel },
    ];
    onSaveRelations(next);
    setCenterId(sourceId);
    setAddOpen(false);
    triggerHaptic('success', true);
    onToast('Relationship added');
  };

  const handleDelete = (relationId: string) => {
    onSaveRelations(relations.filter((r) => r.id !== relationId));
    triggerHaptic('medium', true);
    onToast('Relationship removed');
  };

  const radius = 118;
  const cx = 170;
  const cy = 178;

  return (
    <div className="pt-2">
      <header className="h-14 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 text-[20px] font-bold">Relationships</h1>
        <button
          type="button"
          onClick={() => {
            if (activePeople.length < 2) {
              onToast('Add at least two people first');
              return;
            }
            const first = resolvedCenterId || activePeople[0].id;
            const second =
              activePeople.find((p) => p.id !== first)?.id ?? activePeople[1].id;
            setSourceId(first);
            setTargetId(second);
            setLabel('Friend');
            setAddOpen(true);
          }}
          aria-label="Add relationship"
          className="w-10 h-10 rounded-xl bg-[#141414] border border-[#2A2A2D] flex items-center justify-center text-white hover:bg-[#1E1E1E] cursor-pointer"
        >
          <Plus className="w-5 h-5" />
        </button>
      </header>

      {/* Graph / List segmented control */}
      <div className="mt-2 p-1 rounded-full bg-[#111111] border border-[#222222] grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setMode('graph')}
          className={`py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'graph'
              ? 'bg-white text-black'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          Graph
        </button>
        <button
          type="button"
          onClick={() => setMode('list')}
          className={`py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'list'
              ? 'bg-white text-black'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          List
        </button>
      </div>

      {activePeople.length === 0 ? (
        <div className="mt-6 bg-[#0E0E0E] border border-[#242424] rounded-[20px] p-8 text-center">
          <p className="text-[15px] font-medium text-white">No people yet</p>
          <p className="text-[13px] text-[#8E8E93] mt-1">
            Add people first to map out connections.
          </p>
        </div>
      ) : mode === 'graph' ? (
        <div className="mt-4">
          <div className="flex items-center gap-3 mb-4">
            <label htmlFor="rel-center-select" className="text-sm text-[#8E8E93]">
              Center:
            </label>
            <select
              id="rel-center-select"
              value={resolvedCenterId}
              onChange={(e) => setCenterId(e.target.value)}
              className="bg-[#121212] border border-[#2C2C2E] rounded-xl px-3.5 py-2 text-sm text-white outline-none focus:border-white cursor-pointer"
            >
              {activePeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isSelf && p.name.toUpperCase() !== 'YOU' ? `${p.name} (YOU)` : p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-[#0B0B0B] border border-[#1E1E1E] rounded-[22px] p-3 relative overflow-hidden">
            <div className="w-full max-w-[340px] h-[360px] mx-auto relative">
              <svg
                viewBox="0 0 340 360"
                className="w-full h-full absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                {connections.map((conn, idx) => {
                  const angle =
                    (idx / Math.max(connections.length, 1)) * Math.PI * 2 -
                    Math.PI / 2 -
                    Math.PI / 4;
                  const x = cx + Math.cos(angle) * radius;
                  const y = cy + Math.sin(angle) * radius;
                  return (
                    <line
                      key={conn.relationId}
                      x1={cx}
                      y1={cy}
                      x2={x}
                      y2={y}
                      stroke="#2E2E32"
                      strokeWidth="1.6"
                    />
                  );
                })}
              </svg>

              {/* Center Person Node */}
              {centerPerson && (
                <button
                  type="button"
                  onClick={() => onSelectPerson(centerPerson.id)}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                  style={{ left: `${cx}px`, top: `${cy}px` }}
                >
                  <span className="w-[74px] h-[74px] rounded-full border-2 border-white bg-[#1C1C1E] overflow-hidden flex items-center justify-center shadow-lg">
                    {centerPerson.avatarBase64 ? (
                      <img
                        src={centerPerson.avatarBase64}
                        alt={centerPerson.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-lg font-bold text-white">
                        {getInitials(centerPerson.name)}
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 px-2.5 py-0.5 rounded-md bg-black/85 text-[12px] font-semibold text-white whitespace-nowrap max-w-[140px] truncate">
                    {centerPerson.name}
                  </span>
                </button>
              )}

              {/* Connected Nodes */}
              {connections.map((conn, idx) => {
                const other = activePeople.find((p) => p.id === conn.otherId);
                if (!other) return null;
                const angle =
                  (idx / Math.max(connections.length, 1)) * Math.PI * 2 -
                  Math.PI / 2 -
                  Math.PI / 4;
                const x = cx + Math.cos(angle) * radius;
                const y = cy + Math.sin(angle) * radius;
                return (
                  <button
                    key={conn.relationId}
                    type="button"
                    onClick={() => setCenterId(other.id)}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                    style={{ left: `${x}px`, top: `${y}px` }}
                  >
                    <span className="w-14 h-14 rounded-full border border-[#3A3A3C] bg-[#18181A] overflow-hidden flex items-center justify-center hover:border-white transition-colors">
                      {other.avatarBase64 ? (
                        <img
                          src={other.avatarBase64}
                          alt={other.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-semibold text-white">
                          {getInitials(other.name)}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 px-2 py-0.5 rounded bg-black/85 text-center leading-tight">
                      <span className="block text-[11.5px] font-semibold text-white whitespace-nowrap max-w-[100px] truncate">
                        {other.name}
                      </span>
                      <span className="block text-[10.5px] text-[#8E8E93]">
                        {conn.label}
                      </span>
                    </span>
                  </button>
                );
              })}

              {connections.length === 0 && (
                <p className="absolute bottom-3 left-0 right-0 text-center text-xs text-[#8E8E93]">
                  Tap + to connect {centerPerson?.name ?? 'people'}.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {relations.length === 0 ? (
            <div className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] p-6 text-center text-sm text-[#8E8E93]">
              No relationships yet. Tap + to connect two people.
            </div>
          ) : (
            relations.map((rel) => {
              const a = activePeople.find((p) => p.id === rel.sourceId);
              const b = activePeople.find((p) => p.id === rel.targetId);
              if (!a || !b) return null;
              return (
                <div
                  key={rel.id}
                  className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] px-4 py-3.5 flex items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-[14.5px] font-semibold text-white truncate">
                      {a.name} · {b.name}
                    </div>
                    <div className="text-[12.5px] text-[#8E8E93] mt-0.5">
                      {rel.label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(rel.id)}
                    aria-label={`Remove relationship between ${a.name} and ${b.name}`}
                    className="p-2 rounded-full text-[#8E8E93] hover:text-red-400 hover:bg-[#1A1A1A] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-relation-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAdd}
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="add-relation-title"
                className="text-lg font-semibold text-white"
              >
                Add Relationship
              </h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rel-source" className="text-xs text-[#8E8E93] block mb-1">
                  Person
                </label>
                <select
                  id="rel-source"
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="w-full bg-[#1A1A1A] border border-[#2C2C2E] rounded-xl px-3 py-2.5 text-sm text-white outline-none"
                >
                  {activePeople.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rel-target" className="text-xs text-[#8E8E93] block mb-1">
                  Connected To
                </label>
                <select
                  id="rel-target"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full bg-[#1A1A1A] border border-[#2C2C2E] rounded-xl px-3 py-2.5 text-sm text-white outline-none"
                >
                  {activePeople.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label htmlFor="rel-label" className="text-xs text-[#8E8E93] block mt-4 mb-1.5">
              Relationship Label
            </label>
            <input
              id="rel-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Friend, Colleague, Father"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-xl px-4 py-2.5 text-sm text-white outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {PRESET_LABELS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLabel(preset)}
                  className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                    label === preset
                      ? 'bg-white text-black border-white'
                      : 'bg-[#1A1A1A] text-[#C7C7CC] border-[#2C2C2E]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold cursor-pointer"
              >
                Connect
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

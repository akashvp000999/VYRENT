import { useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import type { CustomFieldDefinition, CustomFieldType } from '../../types/vault';
import { createId } from '../../utils/linkParser';
import { triggerHaptic } from '../../utils/haptics';

interface ManageFieldsViewProps {
  fieldDefs: CustomFieldDefinition[];
  onSave: (next: CustomFieldDefinition[]) => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

const FIELD_TYPES: CustomFieldType[] = ['Text', 'Dropdown', 'Date', 'Number'];

export function ManageFieldsView({
  fieldDefs,
  onSave,
  onBack,
  onToast,
}: ManageFieldsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFieldType>('Text');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Enter a field name');
      return;
    }
    const next: CustomFieldDefinition[] = [
      ...fieldDefs,
      { id: createId(), name: trimmed, type },
    ];
    onSave(next);
    setName('');
    setType('Text');
    setModalOpen(false);
    triggerHaptic('success', true);
    onToast('Custom field added');
  };

  const handleDelete = (id: string) => {
    onSave(fieldDefs.filter((f) => f.id !== id));
    triggerHaptic('medium', true);
    onToast('Custom field removed');
  };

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
        <h1 className="flex-1 text-[20px] font-bold">Custom Fields</h1>
      </header>

      <div className="mt-2 space-y-2.5">
        {fieldDefs.map((field) => (
          <div
            key={field.id}
            className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] px-4 py-3.5 flex items-center gap-3"
          >
            <div className="flex-1 min-w-0">
              <div className="text-[15.5px] font-semibold text-white truncate">
                {field.name}
              </div>
              <div className="text-[12.5px] text-[#8E8E93] mt-0.5">
                {field.type}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(field.id)}
              aria-label={`Delete ${field.name}`}
              className="p-2 rounded-full text-[#8E8E93] hover:text-red-400 hover:bg-[#1A1A1A] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="w-full mt-4 h-12 rounded-full bg-white text-black font-semibold text-[15px] flex items-center justify-center gap-2 hover:bg-[#E5E5EA] transition-colors cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Add Custom Field
      </button>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-field-def-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleAdd}
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="add-field-def-title"
                className="text-lg font-semibold text-white"
              >
                Add Custom Field
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label htmlFor="field-def-name" className="text-xs text-[#8E8E93] block mb-1.5">
              Field Name
            </label>
            <input
              id="field-def-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Blood Group, Club ID"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-white placeholder-[#6E6E73] outline-none"
              autoFocus
            />

            <span className="text-xs text-[#8E8E93] block mt-4 mb-2">Type</span>
            <div className="grid grid-cols-2 gap-2">
              {FIELD_TYPES.map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setType(ft)}
                  className={`py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                    type === ft
                      ? 'bg-white text-black border-white'
                      : 'bg-[#1A1A1A] text-[#C7C7CC] border-[#2C2C2E] hover:bg-[#222222]'
                  }`}
                >
                  {ft}
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold cursor-pointer"
              >
                Save Field
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

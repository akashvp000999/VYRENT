import { useState } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { PersonCategory, PersonProfile } from '../../types/vault';
import { createId } from '../../utils/linkParser';
import { triggerHaptic } from '../../utils/haptics';

interface CategoriesViewProps {
  categories: PersonCategory[];
  people: PersonProfile[];
  onSave: (next: PersonCategory[]) => void;
  onDeleteCategory?: (id: string) => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

export function CategoriesView({
  categories,
  people,
  onSave,
  onDeleteCategory,
  onBack,
  onToast,
}: CategoriesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PersonCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const activePeople = people.filter((p) => !p.isDeleted);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (cat: PersonCategory) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Enter a category name');
      return;
    }

    if (editing) {
      const next = categories.map((c) =>
        c.id === editing.id
          ? {
              ...c,
              name: trimmed,
              description: description.trim() || 'Custom people group.',
            }
          : c
      );
      onSave(next);
      triggerHaptic('success', true);
      onToast('Category updated');
    } else {
      const next: PersonCategory[] = [
        ...categories,
        {
          id: createId(),
          name: trimmed,
          description: description.trim() || 'Custom people group.',
        },
      ];
      onSave(next);
      triggerHaptic('success', true);
      onToast('Category created');
    }

    setEditing(null);
    setName('');
    setDescription('');
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    if (onDeleteCategory) {
      onDeleteCategory(id);
    } else {
      onSave(categories.filter((c) => c.id !== id));
    }
    triggerHaptic('medium', true);
    onToast('Category deleted');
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
        <h1 className="flex-1 text-[19px] font-bold truncate">
          Categories & Sections
        </h1>
        <button
          type="button"
          onClick={openCreate}
          className="px-3.5 py-2 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Category
        </button>
      </header>

      <div className="mt-2 space-y-2.5">
        {categories.length === 0 ? (
          <div className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] p-6 text-center text-sm text-[#8E8E93]">
            No categories yet. Tap Add Category to create your own.
          </div>
        ) : (
          categories.map((cat) => {
            const count = activePeople.filter((p) => p.categoryId === cat.id).length;
            return (
              <div
                key={cat.id}
                className="bg-[#0E0E0E] border border-[#242424] rounded-[18px] px-4 py-4 flex items-start gap-2.5"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-[15.5px] font-semibold text-white truncate">
                    {cat.name}
                  </div>
                  <div className="text-[13px] text-[#8E8E93] mt-1 leading-snug">
                    {cat.description} · {count} {count === 1 ? 'person' : 'people'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-2 rounded-full text-[#8E8E93] hover:text-white hover:bg-[#1A1A1A] cursor-pointer shrink-0"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(cat.id)}
                  aria-label={`Delete ${cat.name}`}
                  className="p-2 rounded-full text-[#8E8E93] hover:text-red-400 hover:bg-[#1A1A1A] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-category-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="create-category-title"
                className="text-lg font-semibold text-white"
              >
                {editing ? 'Edit Category' : 'Create Category'}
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

            <label htmlFor="cat-name" className="text-xs text-[#8E8E93] block mb-1.5">
              Category Name
            </label>
            <input
              id="cat-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Design Circle, Photography"
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-white placeholder-[#6E6E73] outline-none"
              autoFocus
            />

            <label htmlFor="cat-desc" className="text-xs text-[#8E8E93] block mt-4 mb-1.5">
              Description
            </label>
            <textarea
              id="cat-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about who belongs in this section"
              rows={2}
              className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-[14px] px-4 py-3 text-white placeholder-[#6E6E73] outline-none resize-none"
            />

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
                {editing ? 'Save' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

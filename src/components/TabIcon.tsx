export type TabIconName = 'people' | 'notes' | 'want-to-buy' | 'website';

const TAB_ICON_SRC: Record<TabIconName, string> = {
  people:
    '/assets/aistudio/file_0000000074e49211be7fe582e4e6d330_1ebe4392.png',
  notes:
    '/assets/aistudio/file_0000000023349211b238d2301815036a_83f5ba90.png',
  'want-to-buy':
    '/assets/aistudio/file_00000000e3709208b6d475653667519d_0a4d3601.png',
  website:
    '/assets/aistudio/file_00000000a83c9208ad475a4fbb3ca7a1_cd81fcd2.png',
};

interface TabIconProps {
  name: TabIconName;
  className?: string;
}

export function TabIcon({ name, className = 'w-7 h-7' }: TabIconProps) {
  return (
    <img
      src={TAB_ICON_SRC[name]}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`object-contain select-none pointer-events-none mix-blend-screen shrink-0 ${className}`}
    />
  );
}

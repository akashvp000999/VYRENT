export interface ParsedLinkInfo {
  normalizedUrl: string;
  host: string;
  suggestedName: string;
  storeName?: string | null;
}

export interface SavedLinkItem {
  id: string;
  name: string;
  category: string;
  createdAt: string;
  url?: string | null;
  host?: string | null;
  storeName?: string | null;
  price?: string | null;
  note?: string | null;
  purchased?: boolean;
  pinned?: boolean;
  imageUrl?: string | null;
  imageDataUrl?: string | null;
}

export interface LinkVaultConfig {
  title: 'Want to Buy' | 'Website';
  storageKey: string;
  emptySubtitle: string;
  openActionTooltip: string;
  sheetTitleAdd: string;
  linkHint: string;
  nameHint: string;
  categoryHint: string;
  fallbackNameSuffix: string;
}

export type NoteKind = 'text' | 'graph' | 'chart' | 'drawing';
export type NotePaperStyle = 'black' | 'grid' | 'dots' | 'ruled' | 'blank';

export type ChartType =
  | 'bar'
  | 'horizontal-bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'radar';

export interface ChartPoint {
  id: string;
  label: string;
  value: number;
  /** Optional X coordinate used by Scatter plots. */
  x?: number;
  color: string;
}

export interface ChartData {
  type: ChartType;
  subtitle?: string;
  unit?: string;
  showLegend?: boolean;
  showValues?: boolean;
  points: ChartPoint[];
}

export interface GraphNode {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  shape: 'rounded' | 'pill' | 'rect' | 'diamond';
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface GraphData {
  templateId?: string;
  paper: NotePaperStyle;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface NoteItem {
  id: string;
  kind: NoteKind;
  title: string;
  content: string;
  category: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  graph?: GraphData;
  chart?: ChartData;
  /** Drawing PNG data URL (page 1 preview; full copy stored in IndexedDB & full backups). */
  drawingDataUrl?: string | null;
  /** Multi-page Screen Off Memo PNG data URLs (stored in IndexedDB & full backups). */
  drawingPages?: string[];
  drawingPaper?: NotePaperStyle;
  /** Flag when memo is pinned to Always On Display preview mode. */
  aodPinned?: boolean;
}

export interface PersonInfoEntry {
  id: string;
  title: string;
  content: string;
  type: 'note' | 'link';
  createdAt: string;
}

export interface CustomFieldEntry {
  label: string;
  value: string;
}

export interface PersonProfile {
  id: string;
  name: string;
  role: string;
  location: string;
  phone?: string;
  instagram?: string;
  whatsapp?: string;
  email?: string;
  dateOfBirth?: string;
  school?: string;
  college?: string;
  relationWithMe?: string;
  notes?: string;
  categoryId?: string | null;
  isFavourite: boolean;
  updatedAt: string;
  upcomingDate?: string | null;
  avatarBase64?: string | null;
  customFields: CustomFieldEntry[];
  entries: PersonInfoEntry[];
  isDeleted: boolean;
  isSelf?: boolean;
}

export interface RelationshipLink {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
}

export interface PersonCategory {
  id: string;
  name: string;
  description: string;
}

export type CustomFieldType = 'Text' | 'Dropdown' | 'Date' | 'Number';

export interface CustomFieldDefinition {
  id: string;
  name: string;
  type: CustomFieldType;
}

export interface MediaFileItem {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType?: string;
  category: 'photo' | 'document' | 'audio' | 'other';
  uploadedAt: string;
  personId?: string | null;
  previewBase64?: string | null;
  /** Full base64 data URL (stored in IndexedDB & included in export/import backups). */
  dataBase64?: string | null;
  isDeleted: boolean;
}

export interface UserProfile {
  name: string;
  imageDataUrl: string | null;
}

export type AppScreen =
  | 'home'
  | 'people'
  | 'notes'
  | 'want-to-buy'
  | 'website'
  | 'profile'
  | 'security'
  | 'about';

export const WANT_TO_BUY_CONFIG: LinkVaultConfig = {
  title: 'Want to Buy',
  storageKey: 'want_to_buy_items_v1',
  emptySubtitle: 'Paste a link from Amazon, Flipkart, Meesho, Myntra, or any shop.',
  openActionTooltip: 'Buy',
  sheetTitleAdd: 'Add to Want to Buy',
  linkHint: 'Paste shop link or share text (Amazon, Flipkart, Meesho…)',
  nameHint: 'Product name',
  categoryHint: 'Category',
  fallbackNameSuffix: 'Item',
};

export const WEBSITE_CONFIG: LinkVaultConfig = {
  title: 'Website',
  storageKey: 'website_items_v1',
  emptySubtitle: 'Save any useful link with automatic thumbnail previews.',
  openActionTooltip: 'Open',
  sheetTitleAdd: 'Add Website',
  linkHint: 'Paste website link or share text',
  nameHint: 'Website name',
  categoryHint: 'Category (e.g. Tools, Reading, Design)',
  fallbackNameSuffix: '',
};

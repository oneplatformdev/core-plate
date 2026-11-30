import './index.css';

export { PlateEditor, type PlateEditorProps } from '@/components/core-plate-editor';
export { StaticEditor, type StaticEditorProps } from '@/components/core-plate-static-editor';
export {
  createEditorKit,
  EditorKit,
  useEditor,
  type CreateEditorKitOptions,
} from '@/components/editor-kit';
export {
  CharCounterOverlay,
  type CharCounterOverlayProps,
  type CharCounterRender,
  type CharCounterRenderProps,
} from '@/components/char-counter-kit';
export type { EditorValue } from '@/components/plate-types';
export { editorValueToHtml, htmlToEditorValue } from '@/lib/html-convert';
export { Editor, EditorContainer, EditorView, type EditorProps } from '@/components/ui/editor';
export { FixedToolbar } from '@/components/ui/fixed-toolbar';
export { FixedToolbarButtons } from '@/components/ui/fixed-toolbar-buttons';
export { defaultPlateMessages, ukPlateMessages, type PlateMessageKey, type PlateMessages } from '@/i18n/messages';
export { PlateI18nProvider, usePlateI18n } from '@/i18n/provider';
export { FileUploadContext, type FileUploadContextValue, type UploadOptions, type UploadResultLike } from '@/context/file-upload-context';
export { UploadErrorCode, type UploadError } from '@platejs/media/react';
export {
  isPlatePasteActive,
  subscribePlatePasteActive,
  usePlatePasteActive,
} from '@/components/google-docs-paste-kit';

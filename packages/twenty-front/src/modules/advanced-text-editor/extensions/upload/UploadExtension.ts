import { type Editor, Extension } from '@tiptap/core';
import { FileHandlePlugin } from '@tiptap/extension-file-handler';
import { Plugin } from '@tiptap/pm/state';
import { EMAIL_IMAGE_MIME_TYPES } from 'twenty-shared/constants';
import { isDefined } from 'twenty-shared/utils';

import { type AdvancedTextEditorExtensionContext } from '@/advanced-text-editor/types/AdvancedTextEditorExtensionContext';
import { getPositionAfterCursorBlock } from '@/advanced-text-editor/utils/getPositionAfterCursorBlock';
import { insertUploadingFile } from '@/advanced-text-editor/utils/insertUploadingFile';
import { insertUploadingImage } from '@/advanced-text-editor/utils/insertUploadingImage';
import { isImageFile } from '@/advanced-text-editor/utils/isImageFile';

declare module '@tiptap/core' {
  interface Storage {
    upload: AdvancedTextEditorExtensionContext;
  }
}

export const UploadExtension = Extension.create<
  AdvancedTextEditorExtensionContext & { preferEditablePaste?: boolean },
  AdvancedTextEditorExtensionContext
>({
  name: 'upload',

  addOptions: () => ({
    onImageUpload: undefined,
    onImageUploadError: undefined,
    onFileUpload: undefined,
    onFileUploadError: undefined,
  }),

  addStorage() {
    return {
      onImageUpload: this.options.onImageUpload,
      onImageUploadError: this.options.onImageUploadError,
      onFileUpload: this.options.onFileUpload,
      onFileUploadError: this.options.onFileUploadError,
    };
  },

  addProseMirrorPlugins() {
    const {
      onImageUpload,
      onImageUploadError,
      onFileUpload,
      onFileUploadError,
      preferEditablePaste,
    } = this.options;

    if (!isDefined(onImageUpload) && !isDefined(onFileUpload)) {
      return [];
    }

    const insertUploadingFiles = ({
      editor,
      files,
      pos,
    }: {
      editor: Editor;
      files: File[];
      pos: number;
    }) =>
      [...files].reverse().forEach((file) => {
        if (isImageFile(file) && isDefined(onImageUpload)) {
          insertUploadingImage({
            editor,
            file,
            pos,
            onImageUpload,
            onImageUploadError,
          });

          return;
        }

        if (!isImageFile(file) && isDefined(onFileUpload)) {
          insertUploadingFile({
            editor,
            file,
            pos,
            onFileUpload,
            onFileUploadError,
          });
        }
      });

    const allowedMimeTypes: string[] | undefined = isDefined(onFileUpload)
      ? undefined
      : [...EMAIL_IMAGE_MIME_TYPES];

    return [
      new Plugin({
        props: {
          handlePaste: (view, event, slice) => {
            const clipboardData = event.clipboardData;

            if (!clipboardData?.files.length) {
              return false;
            }

            const files = Array.from(clipboardData.files).filter(
              (file) =>
                !allowedMimeTypes || allowedMimeTypes.includes(file.type),
            );

            if (files.length === 0) {
              return false;
            }

            // Word can include a bitmap of the same selection as its HTML.
            if (
              preferEditablePaste &&
              files.every(isImageFile) &&
              clipboardData.getData('text/html') &&
              slice.content.textBetween(0, slice.content.size).trim()
            ) {
              return false;
            }

            event.preventDefault();
            event.stopPropagation();
            insertUploadingFiles({
              editor: this.editor,
              files,
              pos: getPositionAfterCursorBlock(view.state),
            });

            return true;
          },
        },
      }),
      FileHandlePlugin({
        editor: this.editor,
        allowedMimeTypes,
        onDrop: (editor, files, pos) =>
          insertUploadingFiles({ editor, files, pos }),
      }),
    ];
  },
});

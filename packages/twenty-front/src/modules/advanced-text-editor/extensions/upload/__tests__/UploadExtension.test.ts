import { Editor } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Heading } from '@tiptap/extension-heading';
import { Image } from '@tiptap/extension-image';
import { Paragraph } from '@tiptap/extension-paragraph';
import { TableKit } from '@tiptap/extension-table';
import { Text } from '@tiptap/extension-text';

import { UploadExtension } from '@/advanced-text-editor/extensions/upload/UploadExtension';

const pasteImage = (editor: Editor, image: File, html = '') => {
  const event = new Event('paste', { bubbles: true, cancelable: true });

  Object.defineProperty(event, 'clipboardData', {
    value: {
      files: [image],
      getData: (type: string) => (type === 'text/html' ? html : ''),
    },
  });

  editor.view.dom.dispatchEvent(event);
};

describe('UploadExtension', () => {
  const image = new File(['clipboard image'], 'selection.png', {
    type: 'image/png',
  });
  const imageUrl = 'https://twenty.com/selection.png';
  const onImageUpload = jest.fn(async (_file: File) => ({ url: imageUrl }));
  let editor: Editor;

  beforeEach(() => {
    Object.defineProperties(URL, {
      createObjectURL: {
        configurable: true,
        value: jest.fn(() => 'blob:clipboard-image'),
      },
      revokeObjectURL: { configurable: true, value: jest.fn() },
    });
    onImageUpload.mockClear();
    editor = new Editor({
      extensions: [
        Document,
        Paragraph,
        Text,
        Heading,
        TableKit,
        Image,
        UploadExtension.configure({ onImageUpload, preferEditablePaste: true }),
      ],
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  it('preserves editable headings and tables from a mixed clipboard', () => {
    pasteImage(
      editor,
      image,
      '<h2>Account notes</h2><table><tr><td>Follow up</td></tr></table>',
    );

    expect(editor.getHTML()).toContain('<h2>Account notes</h2>');
    expect(editor.getHTML()).toContain('<table');
    expect(editor.getText()).toContain('Follow up');
    expect(onImageUpload).not.toHaveBeenCalled();
  });

  it.each(['', '<p><img src="file:///selection.png"></p>'])(
    'uploads an image when the clipboard has no editable text (%s)',
    async (html) => {
      pasteImage(editor, image, html);

      expect(onImageUpload).toHaveBeenCalledWith(image);
      await expect(onImageUpload.mock.results[0].value).resolves.toEqual({
        url: imageUrl,
      });
      expect(editor.getHTML()).toContain(`src="${imageUrl}"`);
    },
  );
});

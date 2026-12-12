import {PDFDocument, PDFName} from 'pdf-lib';

/** Replace the first page's artwork while keeping its page reference and outline destinations. */
export async function replacePdfCover(original: ArrayBuffer, replacement: ArrayBuffer) {
  try {
    const [document, cover] = await Promise.all([
      PDFDocument.load(original, {updateMetadata: false}),
      PDFDocument.load(replacement, {updateMetadata: false}),
    ]);
    if (cover.getPageCount() !== 1 || document.getPageCount() < 2) throw new Error();
    const [first] = document.getPages();
    const [coverPage] = cover.getPages();
    if (first.getRotation().angle % 360 !== 0 || coverPage.getRotation().angle % 360 !== 0) throw new Error();
    const frame = first.getCropBox();
    const crop = coverPage.getCropBox();
    if (Math.min(frame.width, frame.height, crop.width, crop.height) <= 0) throw new Error();
    const artwork = await document.embedPage(coverPage, {left: crop.x, bottom: crop.y, right: crop.x + crop.width, top: crop.y + crop.height});
    const scale = Math.min(frame.width / artwork.width, frame.height / artwork.height);
    const width = artwork.width * scale, height = artwork.height * scale;
    first.node.set(PDFName.of('Contents'), document.context.obj([]));
    first.node.set(PDFName.of('Resources'), document.context.obj({}));
    first.node.delete(PDFName.of('Annots'));
    first.node.delete(PDFName.of('AA'));
    first.drawPage(artwork, {
      x: frame.x + (frame.width - width) / 2,
      y: frame.y + (frame.height - height) / 2,
      width, height,
    });
    return await document.save({addDefaultPage: false, updateFieldAppearances: false});
  } catch {
    throw new Error('Choose a one-page, unrotated PDF cover for a multi-page PDF.');
  }
}

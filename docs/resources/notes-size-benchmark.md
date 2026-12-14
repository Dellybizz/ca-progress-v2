# Notes size benchmark

Open a note and choose **More → Notes benchmark**. The panel captures a baseline on opening and records the last 30 content changes while open, including while minimized. Reset baseline before an isolated test. Counts are UTF-8 bytes. Image references are counted in the document, and image binaries use separate storage. The latest save shows the direct JSON body or the mutation body before transport wrapping. The panel stores measurements in memory and adds no diagnostics to the save payload.

## Decisions and changes

- The rendered ink outline uses a small geometric tolerance. Stored pressure samples and the geometry used for erasing are preserved.
- Dense private Notes mutations reuse the bounded preview used by the save endpoint. The structured notebook remains in the existing save payload and storage flow.
- Register navigation ignores selection changes made by page ink and tracks the sheet selected for a drawing gesture.
- Database impact is limited to using the existing preview representation. No migration is required.

## Acceptance

The Notes suite covers structured and rendered ink, pressure, masks and multi-page documents. The benchmark regression compares the byte change from brush ink with a page break. A local Chromium run exercised typing, page breaks, drawing, erasing on page 3 and save-body byte measurement. A synthetic 1,000-sample stroke rendered as 325 bytes after the change, down from 4,664 bytes. The original 20-page notebook still needs its own follow-up production test.

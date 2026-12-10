import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { findQuoteRange, findTextRanges } from "../../utils/studyReader.js";

pdfjs.GlobalWorkerOptions.workerSrc = workerSource;

const HIGHLIGHT_COLORS = {
  yellow: "rgba(255, 220, 0, .35)",
  blue: "rgba(77, 160, 255, .28)",
  pink: "rgba(255, 105, 180, .28)",
  green: "rgba(76, 175, 80, .28)",
};

export default function PdfDocumentViewer({
  fileData,
  pageNumber,
  zoom,
  fitWidth,
  annotations,
  searchQuery,
  showPage,
  onLoadSuccess,
  onLoadError,
  onRenderSuccess,
  onRenderError,
}) {
  const frameRef = useRef(null);
  const pageRef = useRef(null);
  const [pageWidth, setPageWidth] = useState(720);
  const [layerRevision, setLayerRevision] = useState(0);
  const [overlays, setOverlays] = useState([]);
  const handleTextLayerSuccess = useCallback(
    () => setLayerRevision((value) => value + 1),
    [],
  );

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const updateWidth = () => {
      setPageWidth(Math.max(240, frame.clientWidth - 36));
    };
    updateWidth();
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(frame);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    const page = pageRef.current;
    const textLayer = page?.querySelector(".react-pdf__Page__textContent");
    if (!page || !textLayer) {
      setOverlays([]);
      return;
    }

    const textNodes = getTextNodes(textLayer);
    const fullText = textNodes.map((node) => node.nodeValue || "").join("");
    const pageBounds = page.getBoundingClientRect();
    const nextOverlays = [];

    for (const annotation of annotations) {
      const range = findQuoteRange(fullText, annotation.anchor_data);
      if (!range) continue;
      const domRange = createDomRange(textNodes, range.start, range.end);
      if (!domRange) continue;
      for (const rect of domRange.getClientRects()) {
        nextOverlays.push({
          id: `annotation-${annotation.id}-${nextOverlays.length}`,
          type: annotation.annotation_type,
          color: HIGHLIGHT_COLORS[annotation.annotation_color] || HIGHLIGHT_COLORS.yellow,
          left: rect.left - pageBounds.left,
          top: rect.top - pageBounds.top,
          width: rect.width,
          height: rect.height,
        });
      }
    }

    for (const range of findTextRanges(fullText, searchQuery)) {
      const domRange = createDomRange(textNodes, range.start, range.end);
      if (!domRange) continue;
      for (const rect of domRange.getClientRects()) {
        nextOverlays.push({
          id: `search-${nextOverlays.length}`,
          type: "search",
          color: "rgba(255, 140, 0, .38)",
          left: rect.left - pageBounds.left,
          top: rect.top - pageBounds.top,
          width: rect.width,
          height: rect.height,
        });
      }
    }
    setOverlays(nextOverlays);
  }, [annotations, layerRevision, searchQuery, showPage]);

  return (
    <div className="study-pdf-frame" ref={frameRef}>
      <Document
        file={fileData}
        onLoadSuccess={onLoadSuccess}
        onLoadError={onLoadError}
        loading={<p role="status">Opening the PDF…</p>}
        error={<p className="error-message" role="alert">This PDF could not be rendered.</p>}
        noData={<p role="status">Choose a PDF to read.</p>}
      >
        {showPage && (
          <div className="study-pdf-scroll">
            <div className="study-pdf-page" ref={pageRef}>
              <Page
                pageNumber={pageNumber}
                width={Math.round(pageWidth * (fitWidth ? 1 : zoom))}
                renderTextLayer
                renderAnnotationLayer={false}
                onRenderSuccess={onRenderSuccess}
                onRenderError={onRenderError}
                onRenderTextLayerSuccess={handleTextLayerSuccess}
                loading={<p role="status">Rendering page {pageNumber}…</p>}
                error={<p className="error-message" role="alert">This page could not be rendered.</p>}
              />
              <div className="study-pdf-annotation-overlay" aria-hidden="true">
                {overlays.map((overlay) => (
                  <span
                    key={overlay.id}
                    className={`study-pdf-annotation-overlay-item is-${overlay.type}`}
                    style={{
                      left: `${overlay.left}px`,
                      top: `${overlay.top}px`,
                      width: `${overlay.width}px`,
                      height: `${overlay.height}px`,
                      "--annotation-color": overlay.color,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </Document>
    </div>
  );
}

function getTextNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}

function createDomRange(nodes, start, end) {
  const range = document.createRange();
  let textOffset = 0;
  let startSet = false;
  let endSet = false;

  for (const node of nodes) {
    const length = node.nodeValue?.length || 0;
    if (!startSet && start <= textOffset + length) {
      range.setStart(node, Math.max(0, start - textOffset));
      startSet = true;
    }
    if (startSet && end <= textOffset + length) {
      range.setEnd(node, Math.max(0, end - textOffset));
      endSet = true;
      break;
    }
    textOffset += length;
  }
  return startSet && endSet ? range : null;
}

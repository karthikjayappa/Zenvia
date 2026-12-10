import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import "../styles/study-reader.css";
import { useAccessibility } from "../components/AccessibilityProvider.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import AccessibleTextView from "../components/study-reader/AccessibleTextView.jsx";
import PdfDocumentViewer from "../components/study-reader/PdfDocumentViewer.jsx";
import StudyReaderLibrary from "../components/study-reader/StudyReaderLibrary.jsx";
import StudyReaderNotes from "../components/study-reader/StudyReaderNotes.jsx";
import StudyReaderToolbar from "../components/study-reader/StudyReaderToolbar.jsx";
import {
  createStudyReaderAnnotation,
  createStudyReaderBookmark,
  deleteStudyDocument,
  deleteStudyReaderAnnotation,
  deleteStudyReaderBookmark,
  getStudyDocumentFile,
  getStudyDocuments,
  getStudyReaderAnnotations,
  getStudyReaderBookmarks,
  getStudyReaderConfig,
  getStudyReaderProgress,
  saveStudyReaderProgress,
  simplifyStudyText,
  uploadStudyDocument,
} from "../services/api.js";
import {
  extractPdfParagraphs,
  findQuoteRange,
  findTextRanges,
  getPageText,
  getSentenceSegments,
} from "../utils/studyReader.js";

const DEFAULT_READER_SETTINGS = {
  fontFamily: "system",
  fontScale: 1,
  lineSpacing: 1.65,
  letterSpacing: 0,
  paragraphSpacing: 16,
  background: "light",
  highlightColor: "yellow",
  readingRuler: false,
  rulerPosition: 35,
  focusReading: false,
  sentenceHighlighting: true,
  paragraphHighlighting: false,
  speechRate: 1,
  voiceURI: "",
};
const MAX_SPEECH_DOCUMENT_CHARS = 16_000;

export default function StudyReader() {
  const { user } = useAuth();
  const {
    speechAvailable,
    speechState,
    speechStatus,
    speakText,
    pauseReading,
    resumeReading,
    stopReading,
  } = useAccessibility();
  const [configuration, setConfiguration] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [fileData, setFileData] = useState(null);
  const [pdfDocument, setPdfDocument] = useState(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [renderedPageNumber, setRenderedPageNumber] = useState(null);
  const [totalPages, setTotalPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageContent, setPageContent] = useState(null);
  const [pageContentError, setPageContentError] = useState("");
  const [readingMode, setReadingMode] = useState("original");
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [annotations, setAnnotations] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [selectedText, setSelectedText] = useState("");
  const [selectedAnchor, setSelectedAnchor] = useState(null);
  const [readerSettings, setReaderSettings] = useState(DEFAULT_READER_SETTINGS);
  const [voices, setVoices] = useState([]);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(-1);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchIndex, setSearchIndex] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [simplifying, setSimplifying] = useState(false);
  const [simplifiedPassage, setSimplifiedPassage] = useState(null);
  const [noteRequested, setNoteRequested] = useState(false);
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [readerError, setReaderError] = useState("");
  const [readerNotice, setReaderNotice] = useState("");
  const [readerProgress, setReaderProgress] = useState(null);
  const openRequestRef = useRef(0);
  const textRequestRef = useRef(0);
  const searchRequestRef = useRef(0);
  const readerShellRef = useRef(null);
  const readingContentRef = useRef(null);
  const speechDocumentMapRef = useRef([]);

  const currentPageText = pageContent?.pageNumber === pageNumber ? pageContent : null;
  const pageAnnotations = useMemo(
    () => annotations.filter((annotation) => annotation.page_number === pageNumber),
    [annotations, pageNumber],
  );
  const currentBookmarks = useMemo(
    () => bookmarks.find((bookmark) => bookmark.page_number === pageNumber),
    [bookmarks, pageNumber],
  );
  const sentenceSegments = useMemo(
    () => getSentenceSegments(currentPageText?.paragraphs || []),
    [currentPageText],
  );
  const textViewStyle = {
    "--reader-font-scale": readerSettings.fontScale,
    "--reader-line-spacing": readerSettings.lineSpacing,
    "--reader-letter-spacing": `${readerSettings.letterSpacing}px`,
    "--reader-paragraph-spacing": `${readerSettings.paragraphSpacing}px`,
    "--reader-font-family": fontFamily(readerSettings.fontFamily),
  };

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const [configResult, documentResult] = await Promise.all([
        getStudyReaderConfig(),
        getStudyDocuments(),
      ]);
      setConfiguration(configResult);
      setDocuments(documentResult.documents);
      setReaderError("");
    } catch (error) {
      setReaderError(`Your study library could not be loaded: ${error.message}`);
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary, user?.id]);

  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speechAvailable || !speech) {
      setVoices([]);
      return undefined;
    }
    const updateVoices = () => setVoices(speech.getVoices());
    updateVoices();
    speech.addEventListener?.("voiceschanged", updateVoices);
    return () => speech.removeEventListener?.("voiceschanged", updateVoices);
  }, [speechAvailable]);

  useEffect(() => {
    if (!selectedDocument || !pdfDocument) return undefined;
    const requestId = ++textRequestRef.current;
    let active = true;
    setPageContent(null);
    setPageContentError("");
    pdfDocument
      .getPage(pageNumber)
      .then((page) => page.getTextContent())
      .then((content) => {
        if (!active || requestId !== textRequestRef.current) return;
        const paragraphs = extractPdfParagraphs(content.items || []);
        setPageContent({
          pageNumber,
          paragraphs,
          text: getPageText(paragraphs),
        });
        setPageContentError(
          paragraphs.length
            ? ""
            : "No selectable text was found on this page. It may be scanned; OCR is required for accessible text and search.",
        );
      })
      .catch((error) => {
        if (active && requestId === textRequestRef.current) {
          setPageContentError(
            `This page’s text could not be extracted: ${error.message}`,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [pdfDocument, pageNumber, selectedDocument]);

  useEffect(() => {
    if (!selectedDocument || !totalPages) return undefined;
    const timeoutId = window.setTimeout(() => {
      saveStudyReaderProgress(selectedDocument.id, pageNumber)
        .then(setReaderProgress)
        .catch((error) => {
          setReaderNotice(`Reading progress could not be saved: ${error.message}`);
        });
    }, 350);
    return () => window.clearTimeout(timeoutId);
  }, [pageNumber, selectedDocument, totalPages]);

  useEffect(() => {
    if (!documentLoading) return undefined;
    const timeoutId = window.setTimeout(() => {
      setDocumentLoading(false);
      setReaderError(
        fileData
          ? "PDF.js did not finish loading this document. Retry to try again."
          : "The private PDF request timed out. Check your connection and retry.",
      );
    }, 30_000);
    return () => window.clearTimeout(timeoutId);
  }, [documentLoading, fileData, selectedDocument]);

  useEffect(() => {
    if (
      !pdfDocument ||
      readingMode !== "original" ||
      renderedPageNumber === pageNumber
    ) {
      return undefined;
    }
    const timeoutId = window.setTimeout(() => {
      setReaderError(
        `Page ${pageNumber} did not finish rendering. Retry opening the PDF.`,
      );
    }, 30_000);
    return () => window.clearTimeout(timeoutId);
  }, [pageNumber, pdfDocument, readingMode, renderedPageNumber]);

  useEffect(() => {
    if (speechState === "idle") {
      setActiveSentenceIndex(-1);
      speechDocumentMapRef.current = [];
    }
  }, [speechState]);

  useEffect(
    () => () => {
      stopReading();
      textRequestRef.current += 1;
      searchRequestRef.current += 1;
    },
    [stopReading],
  );

  function updateReaderSettings(changes) {
    setReaderSettings((current) => ({ ...current, ...changes }));
  }

  async function handleUpload(file) {
    setReaderError("");
    setReaderNotice("");
    if (!file) return;
    const maxBytes =
      configuration?.max_upload_bytes ?? 20 * 1024 * 1024;
    if (!file.size) {
      setReaderError("The selected file is empty.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setReaderError("Choose a file with a .pdf extension.");
      return;
    }
    if (file.size > maxBytes) {
      setReaderError(
        `This file is larger than ${configuration?.max_upload_mb ?? 20} MB.`,
      );
      return;
    }

    setUploading(true);
    try {
      const result = await uploadStudyDocument(file);
      setDocuments((current) => [result.document, ...current]);
      await openDocument(result.document);
    } catch (error) {
      setReaderError(error.message);
    } finally {
      setUploading(false);
    }
  }

  function openDocument(document) {
    stopReading();
    const requestId = ++openRequestRef.current;
    if (selectedDocument) {
      saveStudyReaderProgress(selectedDocument.id, pageNumber).catch((error) => {
        setReaderNotice(`Reading progress could not be saved: ${error.message}`);
      });
    }
    setSelectedDocument(document);
    setFileData(null);
    setPdfDocument(null);
    setRenderedPageNumber(null);
    setPageContent(null);
    setAnnotations([]);
    setBookmarks([]);
    setPageNumber(document.current_page || 1);
    setTotalPages(document.total_pages || 0);
    setReadingMode("original");
    setZoom(1);
    setFitWidth(true);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setReaderError("");
    setReaderNotice("");
    setDocumentLoading(true);
    getStudyDocumentFile(document.id)
      .then((pdfBytes) => {
        if (requestId !== openRequestRef.current) return;
        setReaderError("");
        setFileData(pdfBytes);
      })
      .catch((error) => {
        if (requestId !== openRequestRef.current) return;
        setReaderError(documentRequestError(error));
        setDocumentLoading(false);
      });

    Promise.all([
      getStudyReaderProgress(document.id),
      getStudyReaderAnnotations(document.id),
      getStudyReaderBookmarks(document.id),
    ])
      .then(([progress, annotationResult, bookmarkResult]) => {
        if (requestId !== openRequestRef.current) return;
        setPageNumber(progress.current_page);
        setReaderProgress(progress);
        setAnnotations(annotationResult.annotations);
        setBookmarks(bookmarkResult.bookmarks);
      })
      .catch((error) => {
        if (requestId === openRequestRef.current) {
          setReaderNotice(
            `Saved reading data could not be loaded: ${error.message}`,
          );
        }
      });
  }

  const handleDocumentLoaded = useCallback((pdf) => {
    setPdfDocument(pdf);
    setTotalPages(pdf.numPages);
    setPageNumber((current) => Math.min(current, pdf.numPages));
    setDocumentLoading(false);
    setReaderError("");
  }, []);

  const handleDocumentLoadError = useCallback((error) => {
    setPdfDocument(null);
    setDocumentLoading(false);
    setReaderError(pdfLoadError(error));
  }, []);

  const handlePageRenderSuccess = useCallback(() => {
    setRenderedPageNumber(pageNumber);
    setReaderError("");
  }, [pageNumber]);

  const handlePageRenderError = useCallback((error) => {
    if (error?.name === "RenderingCancelledException") return;
    setRenderedPageNumber(null);
    setReaderError(
      `Page ${pageNumber} could not be rendered: ${error?.message || "Unknown PDF.js error."}`,
    );
  }, [pageNumber]);

  function goToPage(nextPage, fromSpeech = false) {
    if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > totalPages) return;
    if (nextPage === pageNumber) return;
    if (!fromSpeech) stopReading();
    setPageNumber(nextPage);
    setRenderedPageNumber(null);
    setReaderError("");
    setActiveSentenceIndex(-1);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setSelectionMessage("");
  }

  function handlePageInput(event) {
    const nextPage = Number(event.target.value);
    if (event.target.value && Number.isInteger(nextPage)) goToPage(nextPage);
  }

  async function handleDeleteDocument(document) {
    if (!window.confirm(`Delete “${document.filename}” and its saved notes and bookmarks?`)) {
      return;
    }
    setReaderError("");
    if (selectedDocument?.id === document.id) handleBackToLibrary();
    try {
      await deleteStudyDocument(document.id);
      setDocuments((current) => current.filter((entry) => entry.id !== document.id));
      setReaderNotice(`“${document.filename}” and its saved reader data were deleted.`);
    } catch (error) {
      setReaderError(`The PDF could not be deleted: ${error.message}`);
    }
  }

  function handleBackToLibrary() {
    stopReading();
    openRequestRef.current += 1;
    textRequestRef.current += 1;
    setSelectedDocument(null);
    setFileData(null);
    setPdfDocument(null);
    setPageContent(null);
    setTotalPages(0);
    setPageNumber(1);
    setDocumentLoading(false);
    setAnnotations([]);
    setBookmarks([]);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setReaderError("");
  }

  function handleSelectionChange() {
    const selection = window.getSelection?.();
    const selected = selection?.toString() || "";
    const exact = selected.trim();
    const root = readingContentRef.current;
    if (
      !exact ||
      !selection?.rangeCount ||
      !root?.contains(selection.getRangeAt(0).commonAncestorContainer)
    ) {
      return;
    }
    if (exact.length > 3000) {
      setSelectedText("");
      setSelectedAnchor(null);
      setSelectionMessage("Select 3,000 characters or fewer for an annotation.");
      return;
    }

    const range = selection.getRangeAt(0);
    const before = range.cloneRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer, range.startOffset);
    const beforeText = before.toString();
    const after = range.cloneRange();
    after.selectNodeContents(root);
    after.setStart(range.endContainer, range.endOffset);
    const afterText = after.toString();
    const selectedRaw = range.toString();
    const leadingTrim = selectedRaw.length - selectedRaw.trimStart().length;
    const start = beforeText.length + leadingTrim;
    setSelectedText(exact);
    setSelectedAnchor({
      exact,
      prefix: `${beforeText}${selectedRaw.slice(0, leadingTrim)}`.slice(-120),
      suffix: afterText.slice(0, 120),
      start,
      end: start + exact.length,
      mode: readingMode,
    });
    setSelectionMessage("Text selected. Choose an annotation or reading action.");
  }

  async function saveAnnotation(type, color, note = "") {
    if (!selectedDocument || !selectedText || !selectedAnchor) {
      setSelectionMessage("Select text in the current page first.");
      return false;
    }
    setSavingAnnotation(true);
    setReaderError("");
    try {
      const result = await createStudyReaderAnnotation(selectedDocument.id, {
        page_number: pageNumber,
        selected_text: selectedText,
        annotation_type: type,
        annotation_color: color,
        anchor_data: selectedAnchor,
        note,
      });
      setAnnotations((current) => [...current, result.annotation]);
      setSelectionMessage(
        type === "note" ? "Personal note saved." : `${type === "highlight" ? "Highlight" : "Underline"} saved.`,
      );
      setNoteRequested(false);
      window.getSelection?.()?.removeAllRanges();
      setSelectedText("");
      setSelectedAnchor(null);
      return true;
    } catch (error) {
      setReaderError(`The annotation could not be saved: ${error.message}`);
      return false;
    } finally {
      setSavingAnnotation(false);
    }
  }

  async function removeAnnotation(annotation) {
    try {
      await deleteStudyReaderAnnotation(selectedDocument.id, annotation.id);
      setAnnotations((current) =>
        current.filter((entry) => entry.id !== annotation.id),
      );
      setReaderNotice("Annotation removed.");
    } catch (error) {
      setReaderError(`The annotation could not be removed: ${error.message}`);
    }
  }

  async function toggleBookmark() {
    if (!selectedDocument) return;
    if (currentBookmarks) {
      try {
        await deleteStudyReaderBookmark(selectedDocument.id, currentBookmarks.id);
        setBookmarks((current) =>
          current.filter((entry) => entry.id !== currentBookmarks.id),
        );
      } catch (error) {
        setReaderError(`The bookmark could not be removed: ${error.message}`);
      }
      return;
    }
    try {
      const result = await createStudyReaderBookmark(selectedDocument.id, pageNumber);
      setBookmarks((current) => [...current, result.bookmark]);
      setReaderNotice(`Page ${pageNumber} bookmarked.`);
    } catch (error) {
      setReaderError(`The page could not be bookmarked: ${error.message}`);
    }
  }

  async function removeBookmark(bookmark) {
    try {
      await deleteStudyReaderBookmark(selectedDocument.id, bookmark.id);
      setBookmarks((current) =>
        current.filter((entry) => entry.id !== bookmark.id),
      );
    } catch (error) {
      setReaderError(`The bookmark could not be removed: ${error.message}`);
    }
  }

  async function searchDocument(event) {
    event.preventDefault();
    const query = searchText.trim();
    if (!pdfDocument || !query) {
      setSearchResults([]);
      setSearchQuery("");
      setSearchIndex(-1);
      return;
    }

    const requestId = ++searchRequestRef.current;
    setSearching(true);
    setReaderError("");
    try {
      const matches = [];
      for (let page = 1; page <= pdfDocument.numPages; page += 1) {
        if (requestId !== searchRequestRef.current) return;
        const source = await pdfDocument.getPage(page);
        const content = await source.getTextContent();
        const text = getPageText(extractPdfParagraphs(content.items || []));
        for (const range of findTextRanges(text, query)) {
          matches.push({ page_number: page, ...range });
        }
      }
      if (requestId !== searchRequestRef.current) return;
      setSearchQuery(query);
      setSearchResults(matches);
      setSearchIndex(matches.length ? 0 : -1);
      if (matches.length) {
        goToPage(matches[0].page_number);
        setReaderNotice(`${matches.length} match${matches.length === 1 ? "" : "es"} found.`);
      } else {
        setReaderNotice("No matching text was found. Scanned pages may need OCR.");
      }
    } catch (error) {
      setReaderError(`The document could not be searched: ${error.message}`);
    } finally {
      if (requestId === searchRequestRef.current) setSearching(false);
    }
  }

  function moveSearchResult(direction) {
    if (!searchResults.length) return;
    const nextIndex =
      (searchIndex + direction + searchResults.length) % searchResults.length;
    setSearchIndex(nextIndex);
    goToPage(searchResults[nextIndex].page_number);
  }

  function speechVoice() {
    return voices.find((voice) => voice.voiceURI === readerSettings.voiceURI) || null;
  }

  function readPageText(text, baseOffset = 0, page = pageNumber, segments = sentenceSegments) {
    if (!text?.trim()) {
      setSelectionMessage(
        "This page has no extractable text. Scanned PDFs need OCR before they can be read aloud.",
      );
      return;
    }
    const pageMap = [{ page_number: page, start: 0, end: text.length, segments }];
    speechDocumentMapRef.current = pageMap;
    speakText(text, {
      voice: speechVoice(),
      rate: readerSettings.speechRate,
      onBoundary: (event) => {
        if (!Number.isFinite(event.charIndex)) return;
        const character = baseOffset + event.charIndex;
        const sentenceIndex = segments.findIndex(
          (sentence) =>
            character >= sentence.start && character < sentence.end,
        );
        setActiveSentenceIndex(sentenceIndex);
        const activeSentence = segments[sentenceIndex];
        if (readerSettings.paragraphHighlighting && activeSentence) {
          setActiveParagraphIndex(activeSentence.paragraphIndex);
        }
        if (sentenceIndex >= 0 && readerSettings.sentenceHighlighting) {
          document
            .querySelector(".is-active-sentence")
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      },
    });
  }

  function readSelectedText() {
    if (!selectedText || !currentPageText) return;
    const range = findQuoteRange(currentPageText.text, selectedAnchor);
    readPageText(
      selectedText,
      range?.start || 0,
      pageNumber,
      sentenceSegments,
    );
  }

  function readCurrentParagraph() {
    if (!currentPageText?.paragraphs.length) return;
    const index = Math.min(
      activeParagraphIndex,
      currentPageText.paragraphs.length - 1,
    );
    const paragraph = currentPageText.paragraphs[index];
    let start = 0;
    for (let current = 0; current < index; current += 1) {
      start += currentPageText.paragraphs[current].length + 2;
    }
    const segments = sentenceSegments.filter(
      (sentence) => sentence.paragraphIndex === index,
    );
    readPageText(paragraph, start, pageNumber, segments);
  }

  function readCurrentPage() {
    if (!currentPageText) return;
    readPageText(currentPageText.text, 0, pageNumber, sentenceSegments);
  }

  async function readWholeDocument() {
    if (!pdfDocument) return;
    setReaderNotice("Preparing document speech…");
    const pageMap = [];
    const textParts = [];
    let totalLength = 0;
    try {
      for (let pageNumberToRead = 1; pageNumberToRead <= pdfDocument.numPages; pageNumberToRead += 1) {
        const page = await pdfDocument.getPage(pageNumberToRead);
        const content = await page.getTextContent();
        const paragraphs = extractPdfParagraphs(content.items || []);
        const pageText = getPageText(paragraphs);
        if (!pageText) continue;
        const separator = textParts.length ? "\n\n" : "";
        const start = totalLength + separator.length;
        const end = start + pageText.length;
        const segments = getSentenceSegments(paragraphs);
        pageMap.push({
          page_number: pageNumberToRead,
          start,
          end,
          segments,
        });
        textParts.push(pageText);
        totalLength = end;
        if (totalLength > MAX_SPEECH_DOCUMENT_CHARS) {
          setReaderNotice(
            `This document has more than ${MAX_SPEECH_DOCUMENT_CHARS.toLocaleString()} characters. Use “Read current page” or select a shorter passage.`,
          );
          return;
        }
      }
    } catch (error) {
      setReaderError(`The document text could not be prepared for speech: ${error.message}`);
      return;
    }
    const text = textParts.join("\n\n");
    if (!text) {
      setReaderNotice("No extractable text was found. OCR is required for scanned PDFs.");
      return;
    }

    speechDocumentMapRef.current = pageMap;
    setReaderNotice("");
    speakText(text, {
      voice: speechVoice(),
      rate: readerSettings.speechRate,
      onBoundary: (event) => {
        if (!Number.isFinite(event.charIndex)) return;
        const absoluteIndex = event.charIndex;
        const activePage = pageMap.find(
          (item) => absoluteIndex >= item.start && absoluteIndex < item.end,
        );
        if (!activePage) return;
        const localIndex = absoluteIndex - activePage.start;
        const activeSentence = activePage.segments.findIndex(
          (sentence) =>
            localIndex >= sentence.start && localIndex < sentence.end,
        );
        if (activePage.page_number !== pageNumber) {
          goToPage(activePage.page_number, true);
        }
        setActiveSentenceIndex(activeSentence);
        const sentence = activePage.segments[activeSentence];
        if (readerSettings.paragraphHighlighting && sentence) {
          setActiveParagraphIndex(sentence.paragraphIndex);
        }
        if (activeSentence >= 0 && readerSettings.sentenceHighlighting) {
          document
            .querySelector(".is-active-sentence")
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      },
    });
  }

  async function simplifyCurrentPassage() {
    const text = selectedText || currentPageText?.text || "";
    if (!text.trim()) {
      setReaderNotice("Select text or open a page with extractable text first.");
      return;
    }
    const maxChars = configuration?.simplify_max_chars ?? 4000;
    if (text.length > maxChars) {
      setReaderNotice(
        `This passage is longer than ${maxChars.toLocaleString()} characters. Select a shorter section to simplify.`,
      );
      return;
    }
    setSimplifying(true);
    setReaderError("");
    setReaderNotice("");
    try {
      const result = await simplifyStudyText(text);
      setSimplifiedPassage({
        original: text,
        simplified: result.simplified_text,
        label: result.label,
      });
    } catch (error) {
      setReaderError(`The selected text could not be simplified: ${error.message}`);
    } finally {
      setSimplifying(false);
    }
  }

  function toggleFullscreen() {
    const reader = readerShellRef.current;
    if (!reader) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch((error) => {
        setReaderError(`Full-screen reading could not close: ${error.message}`);
      });
    } else if (reader.requestFullscreen) {
      reader.requestFullscreen().catch((error) => {
        setReaderError(`Full-screen reading is unavailable: ${error.message}`);
      });
    } else {
      setReaderNotice("Full-screen reading is not supported by this browser.");
    }
  }

  function updateRulerFromPointer(event) {
    if (!readerSettings.readingRuler) return;
    const target = event.target;
    if (
      !target.closest?.(".reader-readable-content, .react-pdf__Page__textContent")
    ) {
      return;
    }
    const root = readingContentRef.current;
    const bounds = root?.getBoundingClientRect();
    if (!bounds?.height) return;
    const nextPosition = Math.max(
      0,
      Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100),
    );
    updateReaderSettings({ rulerPosition: nextPosition });
  }

  function updateRulerFromFocus(event) {
    if (!readerSettings.readingRuler) return;
    if (
      !event.target.closest?.(".reader-readable-content p, .react-pdf__Page__textContent")
    ) {
      return;
    }
    const root = readingContentRef.current;
    const bounds = root?.getBoundingClientRect();
    const targetBounds = event.target.getBoundingClientRect();
    if (!bounds?.height) return;
    updateReaderSettings({
      rulerPosition: Math.max(
        0,
        Math.min(
          100,
          ((targetBounds.top + targetBounds.height / 2 - bounds.top) / bounds.height) * 100,
        ),
      ),
    });
  }

  if (!selectedDocument) {
    return (
      <div className="study-reader-page">
        <PageHeader
          title="Study Reader"
          description="Read and organize study PDFs with tools that adapt to you."
        />
        {readerNotice && <p className="success-message" role="status">{readerNotice}</p>}
        <StudyReaderLibrary
          documents={documents}
          configuration={configuration}
          loading={libraryLoading}
          uploading={uploading}
          error={readerError}
          onUpload={handleUpload}
          onOpen={openDocument}
          onDelete={handleDeleteDocument}
        />
      </div>
    );
  }

  return (
    <div
      className={`study-reader-page${readerSettings.focusReading ? " is-focus-reading" : ""}`}
      ref={readerShellRef}
    >
      <div className="study-reader-heading">
        <div>
          <p className="eyebrow">STUDY READER</p>
          <h1>{selectedDocument.filename}</h1>
          <p>
            {totalPages || selectedDocument.total_pages}{" "}
            {(totalPages || selectedDocument.total_pages) === 1 ? "page" : "pages"} ·{" "}
            {readerProgress?.progress_percent ??
              selectedDocument.progress_percent ??
              0}% read
          </p>
        </div>
        <div className="study-reader-heading-actions">
          <button type="button" className="study-secondary-button" onClick={handleBackToLibrary}>
            Back to library
          </button>
          <button type="button" className="study-secondary-button" onClick={toggleFullscreen}>
            Full screen
          </button>
        </div>
      </div>

      <StudyReaderToolbar
        readingMode={readingMode}
        onReadingModeChange={(mode) => {
          if (mode === "original") setRenderedPageNumber(null);
          setReadingMode(mode);
        }}
        settings={readerSettings}
        onSettingsChange={updateReaderSettings}
        selectedText={selectedText}
        speechAvailable={speechAvailable}
        speechState={speechState}
        speechStatus={speechStatus}
        voices={voices}
        onReadSelection={readSelectedText}
        onReadParagraph={readCurrentParagraph}
        onReadPage={readCurrentPage}
        onReadDocument={readWholeDocument}
        onPause={pauseReading}
        onResume={resumeReading}
        onStop={stopReading}
        onCreateAnnotation={saveAnnotation}
        onRequestNote={() => setNoteRequested(true)}
        onToggleBookmark={toggleBookmark}
        isBookmarked={Boolean(currentBookmarks)}
        onSimplify={simplifyCurrentPassage}
        simplifying={simplifying}
        selectionMessage={selectionMessage}
      />

      {readerError && (
        <div className="study-reader-error">
          <p className="error-message" role="alert">{readerError}</p>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => openDocument(selectedDocument)}
            disabled={documentLoading}
          >
            Retry opening PDF
          </button>
        </div>
      )}
      {readerNotice && <p className="study-reader-status" role="status">{readerNotice}</p>}
      {documentLoading && <p role="status">Opening your private PDF…</p>}
      {pdfDocument && readingMode === "original" && renderedPageNumber === pageNumber && (
        <p className="study-reader-status" role="status">
          Document loaded. Page {pageNumber} rendered.
        </p>
      )}

      <div className="study-reader-controls">
        <div className="study-page-navigation" role="group" aria-label="PDF page navigation">
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => goToPage(pageNumber - 1)}
            disabled={pageNumber <= 1 || documentLoading}
          >
            Previous page
          </button>
          <label>
            Page
            <input
              type="number"
              min="1"
              max={totalPages || selectedDocument.total_pages}
              value={pageNumber}
              onChange={handlePageInput}
              aria-label="Current PDF page"
            />
            of {totalPages || selectedDocument.total_pages}
          </label>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => goToPage(pageNumber + 1)}
            disabled={
              pageNumber >= (totalPages || selectedDocument.total_pages) ||
              documentLoading
            }
          >
            Next page
          </button>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => {
              setFitWidth(false);
              setZoom((current) => Math.max(0.5, Math.round((current - 0.1) * 10) / 10));
            }}
            disabled={zoom <= 0.5 && !fitWidth}
            aria-label="Zoom out"
          >
            −
          </button>
          <span aria-live="polite">{Math.round((fitWidth ? 1 : zoom) * 100)}%</span>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => {
              setFitWidth(false);
              setZoom((current) => Math.min(2, Math.round((current + 0.1) * 10) / 10));
            }}
            disabled={zoom >= 2 && !fitWidth}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => {
              setFitWidth(true);
              setZoom(1);
            }}
          >
            Fit to width
          </button>
        </div>

        <form className="study-document-search" onSubmit={searchDocument}>
          <label htmlFor="study-reader-search">Find in document</label>
          <input
            id="study-reader-search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            maxLength={120}
            placeholder="Search PDF text"
          />
          <button type="submit" disabled={searching || !searchText.trim()}>
            {searching ? "Searching…" : "Search"}
          </button>
          {searchResults.length > 0 && (
            <div className="study-search-results" role="group" aria-label="Search results">
              <span>{searchIndex + 1} of {searchResults.length}</span>
              <button
                type="button"
                className="study-secondary-button"
                onClick={() => moveSearchResult(-1)}
                aria-label="Previous search result"
              >
                Previous
              </button>
              <button
                type="button"
                className="study-secondary-button"
                onClick={() => moveSearchResult(1)}
                aria-label="Next search result"
              >
                Next
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="study-reader-workspace">
        <main className={`study-reader-reading-pane is-${readerSettings.background}`}>
          <div
            className="study-reader-reading-content"
            ref={readingContentRef}
            onMouseUp={handleSelectionChange}
            onKeyUp={handleSelectionChange}
            onPointerMove={updateRulerFromPointer}
            onFocusCapture={updateRulerFromFocus}
          >
            {fileData ? (
              <PdfDocumentViewer
                fileData={fileData}
                pageNumber={pageNumber}
                zoom={zoom}
                fitWidth={fitWidth}
                annotations={pageAnnotations}
                searchQuery={searchQuery}
                showPage={readingMode === "original"}
                onLoadSuccess={handleDocumentLoaded}
                onLoadError={handleDocumentLoadError}
                onRenderSuccess={handlePageRenderSuccess}
                onRenderError={handlePageRenderError}
              />
            ) : documentLoading ? (
              <p role="status">Loading the PDF file…</p>
            ) : null}

            {readingMode === "accessible" && (
              <>
                {currentPageText?.paragraphs.length ? (
                  <AccessibleTextView
                    paragraphs={currentPageText.paragraphs}
                    annotations={pageAnnotations}
                    searchQuery={searchQuery}
                    activeSentenceIndex={
                      readerSettings.sentenceHighlighting ? activeSentenceIndex : -1
                    }
                    paragraphHighlighting={readerSettings.paragraphHighlighting}
                    activeParagraphIndex={activeParagraphIndex}
                    onParagraphFocus={setActiveParagraphIndex}
                    onSelectionChange={handleSelectionChange}
                    style={textViewStyle}
                  />
                ) : pageContentError ? (
                  <p className="study-no-extracted-text" role="status">
                    {pageContentError}
                  </p>
                ) : (
                  <p role="status">Extracting selectable PDF text…</p>
                )}
              </>
            )}
            {readerSettings.readingRuler && (
              <div
                className="study-reading-ruler"
                aria-hidden="true"
                style={{ top: `${readerSettings.rulerPosition}%` }}
              />
            )}
          </div>
          {readingMode === "original" && pageContentError && (
            <p className="study-no-extracted-text" role="status">{pageContentError}</p>
          )}
        </main>

        <StudyReaderNotes
          annotations={annotations}
          bookmarks={bookmarks}
          selectedText={selectedText}
          noteRequested={noteRequested}
          saving={savingAnnotation}
          onSaveNote={(note) =>
            saveAnnotation("note", readerSettings.highlightColor, note)
          }
          onCancelNote={() => setNoteRequested(false)}
          onRemoveAnnotation={removeAnnotation}
          onGoToPage={goToPage}
          onRemoveBookmark={removeBookmark}
        />
      </div>

      {simplifiedPassage && (
        <section className="study-simplification" aria-labelledby="study-simplified-heading">
          <div className="study-simplification-heading">
            <div>
              <p className="eyebrow">LOCAL AI TRANSFORMATION</p>
              <h2 id="study-simplified-heading">{simplifiedPassage.label}</h2>
            </div>
            <button
              type="button"
              className="study-secondary-button"
              onClick={() => setSimplifiedPassage(null)}
            >
              Return to original
            </button>
          </div>
          <div className="study-simplification-columns">
            <article>
              <h3>Original passage</h3>
              <p>{simplifiedPassage.original}</p>
            </article>
            <article>
              <h3>Simplified passage</h3>
              <p>{simplifiedPassage.simplified}</p>
            </article>
          </div>
        </section>
      )}

      <p className="study-reader-retention-note">
        PDFs, reading position, bookmarks and annotations are saved privately to
        your account until you delete the document. PDF text is processed in
        this reader; only text you explicitly ask to simplify is sent to your
        configured local Ollama model.
      </p>
    </div>
  );
}

function fontFamily(value) {
  if (value === "verdana") return "Verdana, Arial, sans-serif";
  if (value === "serif") return "Georgia, 'Times New Roman', serif";
  return "system-ui, -apple-system, 'Segoe UI', sans-serif";
}

function documentRequestError(error) {
  if (error?.status === 401) {
    return "Your session has expired. Sign in again to open this private PDF.";
  }
  if (error?.status === 404) {
    return "This private PDF was not found or is no longer available.";
  }
  return `This PDF could not be opened: ${error?.message || "The request failed."}`;
}

function pdfLoadError(error) {
  const message = error?.message || "Unknown PDF.js error.";
  if (
    ["InvalidPDFException", "MissingPDFException"].includes(error?.name) ||
    /invalid pdf|malformed|corrupt|missing pdf/i.test(message)
  ) {
    return "This PDF is invalid or corrupted and cannot be displayed.";
  }
  return `PDF.js could not load this document: ${message}`;
}
